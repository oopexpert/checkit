package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.CategoryRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.schema.CategoryAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.schema.CheckElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.schema.Importance;
import de.oopexpert.checkit.domain.schema.Level;
import de.oopexpert.checkit.domain.schema.DefaultQuantity;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import de.oopexpert.checkit.domain.schema.UnitUnderTestName;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** PostgreSQL belegt Constraints, Rennen, Stempel, Mandantenisolation sowie Kategorie-Kaskade, Transaktionsrollback und RESTRICT-FKs. */
@Tag("integration")
class CategoryRepositoryIT {
    private static TestDatabase database;
    private static com.zaxxer.hikari.HikariDataSource pool;
    private static CategoryRepositoryPort repository;
    private static JdbcUnitUnderTestRepository units;
    private static JdbcCategoryTypeRepository assignments;
    private static JdbcCheckElementRepository checkElements;

    @BeforeAll static void startDatabase() {
        database = SharedPostgres.newDatabase();
        var config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl()); config.setUsername(database.user()); config.setPassword(database.password());
        config.setMaximumPoolSize(6);
        pool = new com.zaxxer.hikari.HikariDataSource(config);
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").load().migrate();
        DataSourcePort source = new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return pool; } };
        repository = new JdbcCategoryRepository(source);
        units = new JdbcUnitUnderTestRepository(source);
        assignments = new JdbcCategoryTypeRepository(source);
        checkElements = new JdbcCheckElementRepository(source);
    }

    @AfterAll static void closeDatabase() { if (pool != null) pool.close(); }

    private static DataSourcePort source() {
        return new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return pool; } };
    }

    @Test void enforcesSchemaNameAndReferenceConstraints() throws SQLException {
        long first = createClient("cat-constraint-one");
        long second = createClient("cat-constraint-two");
        CategoryName name = CategoryName.from("Unique Constraint");
        var created = repository.create(first, name, "category_admin");
        assertThrows(CategoryAlreadyExistsException.class,
                () -> repository.create(first, CategoryName.from("UNIQUE CONSTRAINT"), "category_admin"));
        var secondCreated = repository.create(second, name, "category_admin");
        assertEquals("Unique Constraint", secondCreated.name().value());
        assertEquals(1, repository.findAllByClient(first).size());
        assertEquals(created, repository.findAllByClient(first).getFirst());
        assertEquals(secondCreated, repository.findByNameKey(second, name.key()).orElseThrow());
        long third = createClient("cat-constraint-three");
        assertTrue(repository.findByNameKey(third, name.key()).isEmpty());
        assertEquals("23503", sqlState(() -> insertMissingSchema(name)));
        assertEquals("23505", sqlState(() -> insertDuplicateComposite(created.id(), schemaId(first), name)));
    }

    @Test void concurrentSameNameCreatesExactlyOneCategory() throws Exception {
        long client = createClient("cat-race");
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger created = new AtomicInteger(); AtomicInteger conflicts = new AtomicInteger();
        try (var executor = Executors.newFixedThreadPool(2)) {
            var one = executor.submit(() -> tryCreate(client, start, created, conflicts));
            var two = executor.submit(() -> tryCreate(client, start, created, conflicts));
            start.countDown(); one.get(); two.get();
        }
        assertEquals(1, created.get()); assertEquals(1, conflicts.get());
        assertEquals(1, repository.findAllByClient(client).size());
        var target = repository.findByNameKey(client, CategoryName.from("Racing").key()).orElseThrow();
        AtomicInteger renamed = new AtomicInteger(); AtomicInteger stale = new AtomicInteger();
        CountDownLatch renameStart = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var one = executor.submit(() -> tryRename(client, target.id(), "Renamed One", target.version(), renameStart, renamed, stale));
            var two = executor.submit(() -> tryRename(client, target.id(), "Renamed Two", target.version(), renameStart, renamed, stale));
            renameStart.countDown(); one.get(); two.get();
        }
        assertEquals(1, renamed.get()); assertEquals(1, stale.get());
        var winner = repository.findAllByClient(client).getFirst();
        assertEquals(1, winner.version());
        repository.create(client, CategoryName.from("Occupied"), "collision_actor");
        assertThrows(CategoryAlreadyExistsException.class,
                () -> repository.rename(client, winner.id(), CategoryName.from("Occupied"), "collision_actor", winner.version()));
        assertThrows(de.oopexpert.checkit.domain.shared.NotFoundException.class,
                () -> repository.rename(client, Long.MAX_VALUE, CategoryName.from("Unknown"), "missing_actor", 0));
    }

    @Test void recordsAuditStampsAndVersionAndRehydratesWithoutValidation() throws SQLException {
        long client = createClient("cat-audit");
        var created = repository.create(client, CategoryName.from("Valid"), "audit_actor");
        assertEquals(0, created.version());
        assertEquals(".", CategoryName.rehydrate(".", "not-revalidated").value());
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement(
                        "SELECT created_at, updated_at, created_by, updated_by, version FROM category WHERE id = ?")) {
            statement.setLong(1, created.id());
            try (var row = statement.executeQuery()) {
                assertTrue(row.next()); assertNotNull(row.getTimestamp("created_at")); assertNotNull(row.getTimestamp("updated_at"));
                assertEquals("audit_actor", row.getString("created_by")); assertEquals("audit_actor", row.getString("updated_by"));
                assertEquals(0, row.getLong("version"));
            }
        }
        var renamed = repository.rename(client, created.id(), CategoryName.from("Updated"), "rename_actor", 0);
        assertEquals(1, renamed.version());
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT updated_at, updated_by, version FROM category WHERE id = ?")) {
            statement.setLong(1, created.id());
            try (var row = statement.executeQuery()) {
                assertTrue(row.next()); assertNotNull(row.getTimestamp("updated_at"));
                assertEquals("rename_actor", row.getString("updated_by")); assertEquals(1, row.getLong("version"));
            }
        }
    }

    @Test void checkElementTypesEnforceSchemaUniquenessUnitBoundsAndClientScopedReads() throws Exception {
        var typeRepository = new JdbcCheckElementTypeRepository(new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return pool; } });
        long first = createClient("cet-constraint-one"); long second = createClient("cet-constraint-two");
        var name = CheckElementTypeName.from("Fenster");
        var created = typeRepository.create(first, name, "Stück", "cet_actor");
        assertEquals(0, created.version()); assertEquals("Stück", created.unit());
        assertThrows(CheckElementTypeAlreadyExistsException.class,
                () -> typeRepository.create(first, CheckElementTypeName.from("FENSTER"), null, "cet_actor"));
        assertEquals("Fenster", typeRepository.create(second, name, null, "cet_actor").name().value());
        long third = createClient("cet-constraint-three");
        assertTrue(typeRepository.findByNameKey(third, name.key()).isEmpty());
        assertEquals(1, typeRepository.findAllByClient(first).size());
        assertEquals(created, typeRepository.findByNameKey(first, name.key()).orElseThrow());
        var changed = typeRepository.update(first, created.id(), name, "m²", "cet_update_actor", created.version());
        assertEquals(1, changed.version()); assertEquals("m²", changed.unit());
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT updated_at, updated_by FROM check_element_type WHERE id = ?")) {
            statement.setLong(1, created.id()); try (var row = statement.executeQuery()) {
                assertTrue(row.next()); assertNotNull(row.getTimestamp("updated_at")); assertEquals("cet_update_actor", row.getString("updated_by"));
            }
        }
        var cleared = typeRepository.update(first, created.id(), name, null, "cet_clear_actor", changed.version());
        assertEquals(2, cleared.version()); assertEquals(null, cleared.unit());
        assertEquals(cleared, typeRepository.findById(first, created.id()).orElseThrow());
        var competing = typeRepository.create(first, CheckElementTypeName.from("Race"), null, "cet_race_actor");
        AtomicInteger updated = new AtomicInteger(); AtomicInteger stale = new AtomicInteger(); CountDownLatch updateStart = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var one = executor.submit(() -> tryTypeUpdate(typeRepository, first, competing.id(), "Race One", competing.version(), updateStart, updated, stale));
            var two = executor.submit(() -> tryTypeUpdate(typeRepository, first, competing.id(), "Race Two", competing.version(), updateStart, updated, stale));
            updateStart.countDown(); one.get(); two.get();
        }
        assertEquals(1, updated.get()); assertEquals(1, stale.get());
        var winnerType = typeRepository.findById(first, competing.id()).orElseThrow();
        var occupied = typeRepository.create(first, CheckElementTypeName.from("Occupied Type"), null, "cet_actor");
        assertThrows(CheckElementTypeAlreadyExistsException.class, () -> typeRepository.update(first, winnerType.id(), occupied.name(), null, "cet_actor", winnerType.version()));
        assertThrows(de.oopexpert.checkit.domain.shared.NotFoundException.class, () -> typeRepository.update(first, Long.MAX_VALUE, CheckElementTypeName.from("Missing"), null, "actor", 0));
        assertEquals("23514", sqlState(() -> insertInvalidUnit(schemaId(first))));
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT created_at, updated_at, created_by, updated_by, version FROM check_element_type WHERE id = ?")) {
            statement.setLong(1, created.id());
            try (var row = statement.executeQuery()) {
                assertTrue(row.next()); assertNotNull(row.getTimestamp("created_at")); assertNotNull(row.getTimestamp("updated_at"));
                assertEquals("cet_actor", row.getString("created_by")); assertEquals("cet_clear_actor", row.getString("updated_by"));
                assertEquals(2, row.getLong("version"));
            }
        }

        long categoryClient = createClient("cet-delete-category");
        long foreignClient = createClient("cet-delete-foreign");
        var category = repository.create(categoryClient, CategoryName.from("Sanitär"), "cet_actor");
        var assignedType = typeRepository.create(categoryClient, CheckElementTypeName.from("Assigned"), null, "cet_actor");
        var assignment = assignments.create(categoryClient, category.id(), assignedType, Importance.rehydrate(5), Level.rehydrate(5), "cet_actor");
        assertThrows(ReferenceRestrictedException.class, () -> typeRepository.delete(categoryClient, assignedType.id()));
        assertEquals(List.of("Sanitär"), typeRepository.findCategoryNamesUsing(categoryClient, assignedType.id()));

        assertThrows(NotFoundException.class, () -> typeRepository.delete(foreignClient, assignedType.id()));
        assertEquals("Assigned", typeRepository.findById(categoryClient, assignedType.id()).orElseThrow().name().value());
        assertEquals(1, assignments.findAllByCategory(categoryClient, category.id()).size());
        assertTrue(typeRepository.findCategoryNamesUsing(foreignClient, assignedType.id()).isEmpty());

        assignments.delete(categoryClient, assignment.id());
        typeRepository.delete(categoryClient, assignedType.id());
        assertThrows(NotFoundException.class, () -> typeRepository.delete(categoryClient, assignedType.id()));
        assertTrue(typeRepository.findById(categoryClient, assignedType.id()).isEmpty());
    }

    @Test void unitUnderTestConstraintsAndClientScopedReads() throws Exception {
        var units = new JdbcUnitUnderTestRepository(new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return pool; } });
        long first = createClient("uut-one"); long second = createClient("uut-two");
        var category = repository.create(first, CategoryName.from("Büro"), "uut_actor");
        var otherCategory = repository.create(first, CategoryName.from("Lager"), "uut_actor");
        var created = units.create(first, category.id(), de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("Raum 1"), "uut_actor");
        assertEquals(0, created.version()); assertEquals("Büro", created.categoryName());
        assertThrows(de.oopexpert.checkit.domain.schema.UnitUnderTestAlreadyExistsException.class,
                () -> units.create(first, otherCategory.id(), de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("RAUM 1"), "uut_actor"));
        var foreignCategory = repository.create(second, CategoryName.from("Büro"), "uut_actor");
        assertEquals("Raum 1", units.create(second, foreignCategory.id(),
                de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("Raum 1"), "uut_actor").name().value());
        long third = createClient("uut-three"); assertTrue(units.findAllByClient(third).isEmpty());
        assertEquals(created, units.findByNameKey(first, created.name().key()).orElseThrow());
        assertEquals(1, units.findAllByClient(first).size());
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT created_at,updated_at,created_by,updated_by,version FROM unit_under_test WHERE id=?")) {
            statement.setLong(1, created.id()); try (var row = statement.executeQuery()) {
                assertTrue(row.next()); assertNotNull(row.getTimestamp("created_at")); assertNotNull(row.getTimestamp("updated_at"));
                assertEquals("uut_actor", row.getString("created_by")); assertEquals("uut_actor", row.getString("updated_by"));
                assertEquals(0, row.getLong("version"));
            }
        }
        assertEquals("23503", sqlState(() -> insertUnitWithForeignCategory(schemaId(first), foreignCategory.id())));
    }

    @Test void concurrentUnitUnderTestRenamesWithSameVersionUpdateExactlyOnceAndKeepCategoryAndAuditStamp() throws Exception {
        var units = new JdbcUnitUnderTestRepository(new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return pool; } });
        long client = createClient("uut-rename-race");
        var category = repository.create(client, CategoryName.from("Stable Category"), "uut_race_actor");
        var created = units.create(client, category.id(), de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("Original Room"), "uut_race_actor");
        AtomicInteger renamed = new AtomicInteger(); AtomicInteger stale = new AtomicInteger(); CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var one = executor.submit(() -> {
                try { start.await(); units.rename(client, created.id(), de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("Room One"), "winner_one", 0); renamed.incrementAndGet(); }
                catch (de.oopexpert.checkit.domain.shared.VersionConflictException conflict) { stale.incrementAndGet(); }
                catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); throw new IllegalStateException(interrupted); }
            });
            var two = executor.submit(() -> {
                try { start.await(); units.rename(client, created.id(), de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("Room Two"), "winner_two", 0); renamed.incrementAndGet(); }
                catch (de.oopexpert.checkit.domain.shared.VersionConflictException conflict) { stale.incrementAndGet(); }
                catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); throw new IllegalStateException(interrupted); }
            });
            start.countDown(); one.get(); two.get();
        }
        assertEquals(1, renamed.get()); assertEquals(1, stale.get());
        var winner = units.findAllByClient(client).getFirst();
        assertEquals(1, winner.version()); assertEquals("Stable Category", winner.categoryName());
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT updated_at,updated_by,version FROM unit_under_test WHERE id=?")) {
            statement.setLong(1, created.id()); try (var row = statement.executeQuery()) {
                assertTrue(row.next()); assertNotNull(row.getTimestamp("updated_at"));
                assertTrue("winner_one".equals(row.getString("updated_by")) || "winner_two".equals(row.getString("updated_by")));
                assertEquals(1, row.getLong("version"));
            }
        }
    }

    @Test void categoryDeletionRollsBackAssignmentsWhenBlocked() throws Exception {
        long client = createClient("category-delete-blocked");
        long foreignClient = createClient("category-delete-foreign");
        var category = repository.create(client, CategoryName.from("Sanitär"), "category_delete_actor");
        var type = new JdbcCheckElementTypeRepository(source()).create(client, CheckElementTypeName.from("Sauberkeit"), "Stück", "category_delete_actor");
        var assignment = assignments.create(client, category.id(), type, Importance.rehydrate(5), Level.rehydrate(5), "category_delete_actor");
        var withoutElement = units.create(client, category.id(), UnitUnderTestName.from("Waschbecken"), "category_delete_actor");

        var profiles = new JdbcCheckProfileRepository(source());
        var profile = profiles.create(client, de.oopexpert.checkit.domain.profile.CheckProfileName.from("Blocked Profile"), "category_delete_actor");
        var qualityType = new JdbcQualityElementTypeRepository(source()).create(client, profile.id(),
                de.oopexpert.checkit.domain.profile.QualityElementTypeName.from("Clean"), "category_delete_actor");
        var qualityElements = new JdbcQualityElementRepository(source());
        qualityElements.create(client, profile.id(), qualityType.name(), "Sanitär", "Sauberkeit", "category_delete_actor");

        assertEquals(0, withConnection(connection -> JdbcCategoryRepository.lockCategory(connection, foreignClient, category.id())));
        assertEquals(0, withConnection(connection -> JdbcCategoryRepository.deleteAssignments(connection, foreignClient, category.id())));
        assertEquals(0, withConnection(connection -> JdbcCategoryRepository.deleteCategory(connection, foreignClient, category.id())));
        assertTrue(repository.findUnitNamesUsing(foreignClient, category.id()).isEmpty());
        assertEquals(List.of("Blocked Profile"), repository.findProfileNamesUsing(client, category.id()));
        assertTrue(repository.findProfileNamesUsing(foreignClient, category.id()).isEmpty());
        assertEquals(1, assignments.findAllByCategory(client, category.id()).size());

        assertThrows(ReferenceRestrictedException.class, () -> repository.deleteWithAssignments(client, category.id()));
        assertEquals(1, assignments.findAllByCategory(client, category.id()).size());
        assertEquals("Sanitär", repository.findByNameKey(client, category.name().key()).orElseThrow().name().value());

        var withElement = units.create(client, category.id(), UnitUnderTestName.from("WC"), "category_delete_actor");
        checkElements.create(client, withElement.id(), assignment, DefaultQuantity.rehydrate(null), "category_delete_actor");
        assertThrows(ReferenceRestrictedException.class, () -> repository.deleteWithAssignments(client, category.id()));
        assertEquals(java.util.Set.of("Waschbecken", "WC"), java.util.Set.copyOf(repository.findUnitNamesUsing(client, category.id())));
        assertTrue(repository.findUnitNamesUsing(foreignClient, category.id()).isEmpty());
        assertEquals(1, assignments.findAllByCategory(client, category.id()).size());
        assertEquals(0, withConnection(connection -> JdbcCategoryRepository.lockCategory(connection, foreignClient, category.id())));
        assertEquals(0, withConnection(connection -> JdbcCategoryRepository.deleteAssignments(connection, foreignClient, category.id())));
        assertEquals(0, withConnection(connection -> JdbcCategoryRepository.deleteCategory(connection, foreignClient, category.id())));
        assertEquals(1, assignments.findAllByCategory(client, category.id()).size());
        assertEquals(1, repository.findAllByClient(client).size());
        assertEquals(1, assignments.findAllByCategory(client, category.id()).size());

        assertThrows(NotFoundException.class, () -> repository.deleteWithAssignments(foreignClient, category.id()));
        assertEquals(1, assignments.findAllByCategory(client, category.id()).size());
        assertEquals(1, repository.findAllByClient(client).size());

        checkElements.delete(client, checkElements.findAllByUnit(client, withElement.id()).getFirst().id());
        qualityElements.delete(client, profile.id(), "Sanitär", "Sauberkeit", qualityType.name());
        units.deleteWithCheckElements(client, withElement.id());
        units.deleteWithCheckElements(client, withoutElement.id());
        repository.deleteWithAssignments(client, category.id());
        assertTrue(repository.findAllByClient(client).isEmpty());
        assertTrue(assignments.findAllByCategory(client, category.id()).isEmpty());
        assertEquals(type.name().value(), new JdbcCheckElementTypeRepository(source())
                .findByNameKey(client, type.name().key()).orElseThrow().name().value());
    }

    private static void insertUnitWithForeignCategory(long schema, long category) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("INSERT INTO unit_under_test(check_schema_id,category_id,name,name_key,created_by,updated_by) VALUES (?,?,'Bad','bad','actor','actor')")) {
            statement.setLong(1, schema); statement.setLong(2, category); statement.executeUpdate();
        }
    }

    private static int withConnection(SqlIntAction action) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password())) {
            return action.run(connection);
        }
    }

    private static void insertInvalidUnit(long schemaId) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password())) {
            // Eine leere Einheit verletzt den CHECK (1 bis 20 Zeichen oder NULL) direkt; 21 Zeichen lehnt bereits varchar(20) mit 22001 ab.
            try (var insert = connection.prepareStatement("INSERT INTO check_element_type (check_schema_id, name, name_key, unit, created_by, updated_by) VALUES (?, 'Empty Unit', 'empty unit', '', 'actor', 'actor')")) {
                insert.setLong(1, schemaId); insert.executeUpdate();
            }
        }
    }

    private static long createClient(String name) {
        return new JdbcClientRepository(new DataSourcePort() {
            @Override public javax.sql.DataSource dataSource() { return pool; }
        }).create(name, ClientName.lookupKey(name), "category_admin").id();
    }

    private static long schemaId(long clientId) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT id FROM check_schema WHERE client_id = ?")) {
            statement.setLong(1, clientId); try (var row = statement.executeQuery()) { row.next(); return row.getLong(1); }
        }
    }

    private static void insertMissingSchema(CategoryName name) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("INSERT INTO category (check_schema_id, name, name_key, created_by, updated_by) VALUES (-1, ?, ?, 'actor', 'actor')")) {
            statement.setString(1, name.value()); statement.setString(2, name.key()); statement.executeUpdate();
        }
    }

    private static void insertDuplicateComposite(long id, long schemaId, CategoryName name) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password())) {
            connection.setAutoCommit(false);
            try (var statement = connection.createStatement()) {
                // The primary key also rejects duplicate ids; remove it only inside this rolled-back
                // transaction so the (id, check_schema_id) constraint is the rejecting constraint.
                statement.execute("ALTER TABLE category DROP CONSTRAINT category_pkey");
                try (var insert = connection.prepareStatement("INSERT INTO category (id, check_schema_id, name, name_key, created_by, updated_by) OVERRIDING SYSTEM VALUE VALUES (?, ?, ?, ?, 'actor', 'actor')")) {
                    insert.setLong(1, id); insert.setLong(2, schemaId); insert.setString(3, name.value());
                    insert.setString(4, "composite-" + name.key()); insert.executeUpdate();
                } catch (SQLException failure) {
                    connection.rollback();
                    throw failure;
                }
                connection.rollback();
                throw new AssertionError("Expected the composite unique constraint to reject duplicate values");
            }
        }
    }

    private static String sqlState(SqlAction action) throws SQLException {
        SQLException failure = assertThrows(SQLException.class, action::run); return failure.getSQLState();
    }

    private static void tryCreate(long client, CountDownLatch start, AtomicInteger created, AtomicInteger conflicts) {
        try {
            start.await(); repository.create(client, CategoryName.from("Racing"), "race_actor"); created.incrementAndGet();
        } catch (CategoryAlreadyExistsException duplicate) {
            conflicts.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt(); throw new IllegalStateException(interrupted);
        }
    }

    private static void tryRename(long client, long categoryId, String name, long version, CountDownLatch start,
            AtomicInteger renamed, AtomicInteger stale) {
        try {
            start.await(); repository.rename(client, categoryId, CategoryName.from(name), "race_actor", version); renamed.incrementAndGet();
        } catch (de.oopexpert.checkit.domain.shared.VersionConflictException conflict) {
            stale.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt(); throw new IllegalStateException(interrupted);
        }
    }

    private static void tryTypeUpdate(JdbcCheckElementTypeRepository repository, long client, long id, String name, long version,
            CountDownLatch start, AtomicInteger updated, AtomicInteger stale) {
        try {
            start.await(); repository.update(client, id, CheckElementTypeName.from(name), null, "cet_race_actor", version); updated.incrementAndGet();
        } catch (de.oopexpert.checkit.domain.shared.VersionConflictException conflict) { stale.incrementAndGet(); }
        catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); throw new IllegalStateException(interrupted); }
    }

    @FunctionalInterface private interface SqlAction { void run() throws SQLException; }
    @FunctionalInterface private interface SqlIntAction { int run(java.sql.Connection connection) throws SQLException; }
}
