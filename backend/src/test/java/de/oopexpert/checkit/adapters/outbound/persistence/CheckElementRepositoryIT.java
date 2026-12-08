package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.CheckElementRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.CategoryName;
import de.oopexpert.checkit.domain.CheckElementAlreadyExistsException;
import de.oopexpert.checkit.domain.CheckElementTypeName;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.FieldError;
import de.oopexpert.checkit.domain.MaxValue;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.UnitUnderTestName;
import de.oopexpert.checkit.domain.ValidationException;
import de.oopexpert.checkit.domain.VersionConflictException;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** PostgreSQL uniquely verifies coupled foreign keys, SQLSTATE mapping, atomic versioning and client-scoped writes/deletes. */
@Tag("integration")
class CheckElementRepositoryIT {
    private static TestDatabase database;
    private static com.zaxxer.hikari.HikariDataSource pool;
    private static CheckElementRepositoryPort repository;

    @BeforeAll
    static void startDatabase() {
        database = SharedPostgres.newDatabase();
        var config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(6);
        pool = new com.zaxxer.hikari.HikariDataSource(config);
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").load().migrate();
        repository = new JdbcCheckElementRepository(source());
    }

    @AfterAll
    static void closeDatabase() {
        if (pool != null) pool.close();
    }

    @Test
    void constraintsMapToDomainErrors() {
        Fixture fixture = fixture("constraints");
        var created = repository.create(fixture.client(), fixture.unit().id(), fixture.assignment(), MaxValue.rehydrate(null), "creator");
        assertNull(created.maxValue().value());
        assertThrows(CheckElementAlreadyExistsException.class,
                () -> repository.create(fixture.client(), fixture.unit().id(), fixture.assignment(), MaxValue.rehydrate(2), "duplicate"));

        for (int invalid : new int[] {0, 1_000_001}) {
            ValidationException failure = assertThrows(ValidationException.class,
                    () -> repository.changeMaxValue(fixture.client(), created, MaxValue.rehydrate(invalid), "invalid", created.version()));
            assertEquals("VALIDATION_FAILED", failure.code());
            assertEquals(new FieldError("maxValue", "MAX_VALUE_OUT_OF_RANGE", Map.of("min", 1, "max", 1_000_000)),
                    failure.fieldErrors().getFirst());
        }
    }

    @Test
    void coupledForeignKeysMapToDomainErrors() throws SQLException {
        Fixture fixture = fixture("coupled-fk");
        Fixture sameClientOtherCategory = fixtureWithClient(fixture.client(), "same-category");
        Fixture foreignClient = fixture("foreign-client");
        repository.create(fixture.client(), fixture.unit().id(), fixture.assignment(), MaxValue.rehydrate(null), "creator");

        ValidationException sameClientFailure = assertThrows(ValidationException.class,
                () -> repository.create(fixture.client(), fixture.unit().id(), sameClientOtherCategory.assignment(), MaxValue.rehydrate(null), "actor"));
        assertEquals("CHECK_ELEMENT_TYPE_UNKNOWN", sameClientFailure.fieldErrors().getFirst().code());
        ValidationException otherClientFailure = assertThrows(ValidationException.class,
                () -> repository.create(fixture.client(), fixture.unit().id(), foreignClient.assignment(), MaxValue.rehydrate(null), "actor"));
        assertEquals("CHECK_ELEMENT_TYPE_UNKNOWN", otherClientFailure.fieldErrors().getFirst().code());

        assertEquals("23503", sqlState(() -> insertWithWrongUnitCategory(fixture, sameClientOtherCategory)));
        assertEquals("23001", sqlState(() -> deleteUnit(fixture.unit().id())));
        assertEquals("23001", sqlState(() -> deleteAssignment(fixture.assignment().id())));
    }

    @Test
    void versionedWritesAreAtomicAndClientScoped() throws Exception {
        Fixture fixture = fixture("version-race");
        long foreignClient = client("foreign-writer");
        var element = repository.create(fixture.client(), fixture.unit().id(), fixture.assignment(), MaxValue.rehydrate(3), "creator");
        AtomicInteger updated = new AtomicInteger();
        AtomicInteger conflicts = new AtomicInteger();
        CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var one = executor.submit(() -> tryChange(fixture.client(), element, 4, "writer_one", start, updated, conflicts));
            var two = executor.submit(() -> tryChange(fixture.client(), element, 5, "writer_two", start, updated, conflicts));
            start.countDown();
            one.get();
            two.get();
        }
        assertEquals(1, updated.get());
        assertEquals(1, conflicts.get());

        var current = repository.findByTypeNameKey(fixture.client(), fixture.unit().id(), fixture.type().name().key()).orElseThrow();
        RowState before = rowState(current.id());
        assertEquals(1, before.version());
        assertTrue(List.of(4, 5).contains(before.maxValue()));
        assertTrue(List.of("writer_one", "writer_two").contains(before.updatedBy()));

        NotFoundException foreignUpdate = assertThrows(NotFoundException.class, () -> repository.changeMaxValue(foreignClient, current,
                MaxValue.rehydrate(8), "foreign", current.version()));
        assertEquals("CHECK_ELEMENT_NOT_FOUND", foreignUpdate.code());
        NotFoundException foreignDelete = assertThrows(NotFoundException.class, () -> repository.delete(foreignClient, current.id()));
        assertEquals("CHECK_ELEMENT_NOT_FOUND", foreignDelete.code());
        assertEquals(before, rowState(current.id()));

        assertTrue(repository.findByTypeNameKey(foreignClient, fixture.unit().id(), fixture.type().name().key()).isEmpty());
        assertTrue(repository.findAllByUnit(foreignClient, fixture.unit().id()).isEmpty());
        NotFoundException foreignCreate = assertThrows(NotFoundException.class,
                () -> repository.create(foreignClient, fixture.unit().id(), fixture.assignment(), MaxValue.rehydrate(6), "foreign"));
        assertEquals("UNIT_UNDER_TEST_NOT_FOUND", foreignCreate.code());
        assertEquals(1, repository.findAllByUnit(fixture.client(), fixture.unit().id()).size());

        repository.delete(fixture.client(), current.id());
        NotFoundException secondDelete = assertThrows(NotFoundException.class, () -> repository.delete(fixture.client(), current.id()));
        assertEquals("CHECK_ELEMENT_NOT_FOUND", secondDelete.code());
        assertFalse(repository.findByTypeNameKey(fixture.client(), fixture.unit().id(), fixture.type().name().key()).isPresent());
    }

    private static DataSourcePort source() {
        return new DataSourcePort() {
            @Override public javax.sql.DataSource dataSource() { return pool; }
        };
    }

    private static Fixture fixture(String prefix) {
        long client = client(prefix);
        return fixtureWithClient(client, prefix);
    }

    private static Fixture fixtureWithClient(long client, String prefix) {
        var categories = new JdbcCategoryRepository(source());
        var types = new JdbcCheckElementTypeRepository(source());
        var assignments = new JdbcCategoryTypeRepository(source());
        var units = new JdbcUnitUnderTestRepository(source());
        var category = categories.create(client, CategoryName.from("Category " + prefix), "test_actor");
        var type = types.create(client, CheckElementTypeName.from("Type " + prefix), "unit", "test_actor");
        var assignment = assignments.create(client, category.id(), type, de.oopexpert.checkit.domain.Importance.rehydrate(5), "test_actor");
        var unit = units.create(client, category.id(), UnitUnderTestName.from("Unit " + prefix), "test_actor");
        return new Fixture(client, unit, type, assignment);
    }

    private static long client(String prefix) {
        String unique = prefix + "-" + UUID.randomUUID();
        return new JdbcClientRepository(source()).create(unique, ClientName.lookupKey(unique), "check_element_it").id();
    }

    private static void insertWithWrongUnitCategory(Fixture unitOwner, Fixture assignmentOwner) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("INSERT INTO check_element(unit_under_test_id,categorized_check_element_type_id,category_id,created_by,updated_by) VALUES(?,?,?,'actor','actor')")) {
            statement.setLong(1, unitOwner.unit().id());
            statement.setLong(2, assignmentOwner.assignment().id());
            statement.setLong(3, assignmentOwner.unit().categoryId());
            statement.executeUpdate();
        }
    }

    private static void deleteUnit(long unitId) throws SQLException { execute("DELETE FROM unit_under_test WHERE id=?", unitId); }
    private static void deleteAssignment(long assignmentId) throws SQLException {
        execute("DELETE FROM categorized_check_element_type WHERE id=?", assignmentId);
    }
    private static void execute(String sql, long id) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, id);
            statement.executeUpdate();
        }
    }

    private static String sqlState(SqlAction action) throws SQLException {
        return assertThrows(SQLException.class, action::run).getSQLState();
    }

    private static RowState rowState(long elementId) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT max_value,version,updated_by FROM check_element WHERE id=?")) {
            statement.setLong(1, elementId);
            try (var row = statement.executeQuery()) {
                assertTrue(row.next());
                return new RowState(row.getInt("max_value"), row.getLong("version"), row.getString("updated_by"));
            }
        }
    }

    private static void tryChange(long clientId, de.oopexpert.checkit.domain.CheckElement element, int value, String actor,
            CountDownLatch start, AtomicInteger updated, AtomicInteger conflicts) {
        try {
            start.await();
            repository.changeMaxValue(clientId, element, MaxValue.rehydrate(value), actor, element.version());
            updated.incrementAndGet();
        } catch (VersionConflictException conflict) {
            conflicts.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(interrupted);
        }
    }

    private record Fixture(long client, de.oopexpert.checkit.domain.UnitUnderTest unit,
            de.oopexpert.checkit.domain.CheckElementType type, de.oopexpert.checkit.domain.CategoryTypeAssignment assignment) { }
    private record RowState(int maxValue, long version, String updatedBy) { }
    @FunctionalInterface private interface SqlAction { void run() throws SQLException; }
}
