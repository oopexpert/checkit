package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.CategoryTypeRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.schema.CategoryTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CheckElementType;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.schema.Importance;
import de.oopexpert.checkit.domain.schema.Level;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** PostgreSQL uniquely verifies coupled schema foreign keys, DELETE restriction mapping and atomic optimistic updates. */
@Tag("integration")
class CategoryTypeRepositoryIT {
    private static TestDatabase database;
    private static com.zaxxer.hikari.HikariDataSource pool;
    private static CategoryTypeRepositoryPort repository;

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
        repository = new JdbcCategoryTypeRepository(source());
    }

    @AfterAll
    static void closeDatabase() {
        if (pool != null) pool.close();
    }

    @Test
    void constraintsMapToDomainErrors() throws SQLException {
        long client = client("constraints");
        var category = category(client, "Constraint Category");
        var type = type(client, "Constraint Type");
        repository.create(client, category.id(), type, Importance.rehydrate(5), Level.rehydrate(5), "constraint_actor");

        assertThrows(CategoryTypeAlreadyExistsException.class,
                () -> repository.create(client, category.id(), type, Importance.rehydrate(6), Level.rehydrate(5), "duplicate_actor"));
        ValidationException invalidImportance = assertThrows(ValidationException.class,
                () -> repository.create(client, category.id(), type(client, "Out Of Range"), Importance.rehydrate(11), Level.rehydrate(5), "range_actor"));
        assertEquals("VALIDATION_FAILED", invalidImportance.code());
        assertEquals(new FieldError("importance", "IMPORTANCE_OUT_OF_RANGE", java.util.Map.of("min", 1, "max", 10)),
                invalidImportance.fieldErrors().getFirst());
        assertEquals("23514", sqlState(() -> insertInvalidImportance(client, category.id(), type(client, "Direct Invalid"))));
    }

    @Test
    void foreignSchemaReferencesMapToDomainErrors() throws SQLException {
        long first = client("foreign-first");
        long second = client("foreign-second");
        var firstCategory = category(first, "First Category");
        var secondCategory = category(second, "Second Category");
        var firstType = type(first, "First Type");
        var secondType = type(second, "Second Type");

        NotFoundException foreignCategory = assertThrows(NotFoundException.class,
                () -> repository.create(first, secondCategory.id(), firstType, Importance.rehydrate(2), Level.rehydrate(5), "foreign_actor"));
        assertEquals("CATEGORY_NOT_FOUND", foreignCategory.code());
        ValidationException foreignType = assertThrows(ValidationException.class,
                () -> repository.create(first, firstCategory.id(), secondType, Importance.rehydrate(2), Level.rehydrate(5), "foreign_actor"));
        assertEquals("CHECK_ELEMENT_TYPE_UNKNOWN", foreignType.fieldErrors().getFirst().code());

        repository.create(first, firstCategory.id(), firstType, Importance.rehydrate(2), Level.rehydrate(5), "delete_actor");
        var assignment = repository.findByTypeNameKey(first, firstCategory.id(), firstType.name().key()).orElseThrow();
        var unit = new JdbcUnitUnderTestRepository(source()).create(first, firstCategory.id(),
                de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("Referenced Unit"), "delete_actor");
        new JdbcCheckElementRepository(source()).create(first, unit.id(), assignment,
                de.oopexpert.checkit.domain.schema.DefaultQuantity.rehydrate(null), "delete_actor");
        var profiles = new JdbcCheckProfileRepository(source());
        var profile = profiles.create(first, de.oopexpert.checkit.domain.profile.CheckProfileName.from("Profile One"), "delete_actor");
        var qualityTypes = new JdbcQualityElementTypeRepository(source());
        qualityTypes.create(first, profile.id(), de.oopexpert.checkit.domain.profile.QualityElementTypeName.from("Clean"), "delete_actor");
        new JdbcQualityElementRepository(source()).create(first, profile.id(),
                de.oopexpert.checkit.domain.profile.QualityElementTypeName.from("Clean"), "First Category", "First Type", "delete_actor");
        assertThrows(ReferenceRestrictedException.class, () -> repository.delete(first, assignment.id()));
        assertEquals(List.of("Referenced Unit"), repository.findUnitNamesUsing(first, assignment.id()));
        assertEquals(List.of("Profile One"), repository.findProfileNamesUsing(first, assignment.id()));
        assertTrue(repository.findProfileNamesUsing(second, assignment.id()).isEmpty());
        assertTrue(profiles.findByNameKey(first, "profile one").isPresent());
        // ON DELETE RESTRICT meldet PostgreSQL als restrict_violation (23001), nicht als 23503 (NO ACTION).
        assertEquals("23001", sqlState(() -> deleteCategory(firstCategory.id())));
        assertEquals("23001", sqlState(() -> deleteType(firstType.id())));
    }

    @Test
    void versionedUpdateIsAtomicAndClientScoped() throws Exception {
        long client = client("update-race");
        long foreignClient = client("update-foreign");
        var category = category(client, "Race Category");
        var type = type(client, "Race Type");
        var foreignCategory = category(foreignClient, "Foreign Category");
        var foreignType = type(foreignClient, "Foreign Type");
        var assignment = repository.create(client, category.id(), type, Importance.rehydrate(3), Level.rehydrate(7), "create_actor");
        assertEquals(3, assignment.importance().value(), "Anlegen schreibt die Gewichtung in ihre Spalte");
        assertEquals(7, assignment.level().value(), "Anlegen schreibt die Ebene in ihre Spalte");

        NotFoundException foreignDelete = assertThrows(NotFoundException.class, () -> repository.delete(foreignClient, assignment.id()));
        assertEquals("CATEGORY_TYPE_NOT_FOUND", foreignDelete.code());
        assertTrue(repository.findUnitNamesUsing(foreignClient, assignment.id()).isEmpty());
        assertTrue(repository.findByTypeNameKey(client, category.id(), type.name().key()).isPresent());

        AtomicInteger updated = new AtomicInteger();
        AtomicInteger conflicts = new AtomicInteger();
        CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var one = executor.submit(() -> tryChange(client, assignment, 4, "race_one", start, updated, conflicts));
            var two = executor.submit(() -> tryChange(client, assignment, 5, "race_two", start, updated, conflicts));
            start.countDown();
            one.get();
            two.get();
        }
        assertEquals(1, updated.get());
        assertEquals(1, conflicts.get());
        assertTrue(repository.findAllByCategory(foreignClient, category.id()).isEmpty());
        assertTrue(repository.findByTypeNameKey(foreignClient, category.id(), type.name().key()).isEmpty());
        var current = repository.findByTypeNameKey(client, category.id(), type.name().key()).orElseThrow();
        // Das Rennen schreibt Gewichtung und Ebene gemeinsam (Ebene = Gewichtung + 1): beide kommen aus demselben Gewinner.
        assertEquals(current.importance().value() + 1, current.level().value(), "Aendern schreibt die geaenderte Ebene");
        assertTrue(current.level().value() != 7, "die Ebene des Anlegens wurde ueberschrieben");
        int importanceBefore;
        String updatedByBefore;
        long versionBefore;
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT importance,updated_by,version FROM categorized_check_element_type WHERE id=?")) {
            statement.setLong(1, current.id());
            try (var row = statement.executeQuery()) {
                assertTrue(row.next());
                importanceBefore = row.getInt("importance");
                updatedByBefore = row.getString("updated_by");
                versionBefore = row.getLong("version");
            }
        }
        NotFoundException foreignUpdate = assertThrows(NotFoundException.class,
                () -> repository.change(foreignClient, current, Importance.rehydrate(8), Level.rehydrate(5), "foreign_actor", current.version()));
        assertEquals("CATEGORY_TYPE_NOT_FOUND", foreignUpdate.code());
        assertTrue(repository.findAllByCategory(foreignClient, foreignCategory.id()).isEmpty());
        assertTrue(repository.findByTypeNameKey(foreignClient, foreignCategory.id(), foreignType.name().key()).isEmpty());

        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT importance,updated_by,version FROM categorized_check_element_type WHERE id=?")) {
            statement.setLong(1, current.id());
            try (var row = statement.executeQuery()) {
                assertTrue(row.next());
                assertEquals(importanceBefore, row.getInt("importance"));
                assertEquals(updatedByBefore, row.getString("updated_by"));
                assertEquals(versionBefore, row.getLong("version"));
            }
        }
        var unit = new JdbcUnitUnderTestRepository(source()).create(client, category.id(),
                de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("Scoped Unit"), "create_actor");
        var currentAssignment = repository.findByTypeNameKey(client, category.id(), type.name().key()).orElseThrow();
        var element = new JdbcCheckElementRepository(source()).create(client, unit.id(), currentAssignment,
                de.oopexpert.checkit.domain.schema.DefaultQuantity.rehydrate(null), "create_actor");
        assertEquals(List.of("Scoped Unit"), repository.findUnitNamesUsing(client, currentAssignment.id()));
        assertTrue(repository.findUnitNamesUsing(foreignClient, currentAssignment.id()).isEmpty());
        NotFoundException scopedDelete = assertThrows(NotFoundException.class,
                () -> repository.delete(foreignClient, currentAssignment.id()));
        assertEquals("CATEGORY_TYPE_NOT_FOUND", scopedDelete.code());
        assertEquals(1, new JdbcCheckElementRepository(source()).findAllByUnit(client, unit.id()).size());
        new JdbcCheckElementRepository(source()).delete(client, element.id());
        repository.delete(client, currentAssignment.id());
        NotFoundException secondDelete = assertThrows(NotFoundException.class, () -> repository.delete(client, currentAssignment.id()));
        assertEquals("CATEGORY_TYPE_NOT_FOUND", secondDelete.code());
    }

    /**
     * Risiko: Entfernen einer Zuordnung loescht in EINER Transaktion zuerst nur die automatisch angelegten Pruefmerkmale
     * ({@code auto_created}) und dann die Zuordnung; ein Konflikt ({@code 23001} durch von Hand gepflegte Zeile oder
     * Qualitaetsmerkmal) muss das Mitloeschen zurueckrollen. Kein Fake belegt das, die Fakes skripten die Blocker nur.
     */
    @Test
    void removingAssignmentDeletesOnlyAutoCreatedCheckElementsAndRollsBackOnConflict() throws Exception {
        long client = client("auto-remove");
        long foreignClient = client("auto-remove-foreign");
        var category = category(client, "Auto Category");
        var units = new JdbcUnitUnderTestRepository(source());
        var elements = new JdbcCheckElementRepository(source());
        var unitOne = units.create(client, category.id(), de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("Unit One"), "auto_actor");
        var unitTwo = units.create(client, category.id(), de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("Unit Two"), "auto_actor");
        var onlyAuto = repository.create(client, category.id(), type(client, "Only Auto"), Importance.rehydrate(1), Level.rehydrate(5), "auto_actor");
        var mixed = repository.create(client, category.id(), type(client, "Mixed"), Importance.rehydrate(1), Level.rehydrate(5), "auto_actor");
        var withQuality = repository.create(client, category.id(), type(client, "With Quality"), Importance.rehydrate(1), Level.rehydrate(5), "auto_actor");
        var quantity = de.oopexpert.checkit.domain.schema.DefaultQuantity.rehydrate(3);
        markAutoCreated(elements.create(client, unitOne.id(), onlyAuto, quantity, "auto_actor").id());
        markAutoCreated(elements.create(client, unitTwo.id(), onlyAuto, quantity, "auto_actor").id());
        elements.create(client, unitOne.id(), mixed, quantity, "auto_actor");
        markAutoCreated(elements.create(client, unitTwo.id(), mixed, quantity, "auto_actor").id());
        markAutoCreated(elements.create(client, unitOne.id(), withQuality, quantity, "auto_actor").id());
        var profile = new JdbcCheckProfileRepository(source()).create(client,
                de.oopexpert.checkit.domain.profile.CheckProfileName.from("Auto Profile"), "auto_actor");
        new JdbcQualityElementTypeRepository(source()).create(client, profile.id(),
                de.oopexpert.checkit.domain.profile.QualityElementTypeName.from("Clean"), "auto_actor");
        new JdbcQualityElementRepository(source()).create(client, profile.id(),
                de.oopexpert.checkit.domain.profile.QualityElementTypeName.from("Clean"), "Auto Category", "With Quality", "auto_actor");

        // (b) von Hand gepflegte Zeile blockiert; die automatische Zeile bleibt (Rollback), Namen nur der manuellen Zeile
        assertThrows(ReferenceRestrictedException.class, () -> repository.delete(client, mixed.id()));
        assertEquals(2, countCheckElements(mixed.id()), "beide Zeilen noch vorhanden");
        assertEquals(List.of("Unit One"), repository.findUnitNamesUsing(client, mixed.id()), "nur Pruefobjekte mit manueller Zeile");
        // (c) nur ein Qualitaetsmerkmal blockiert: die automatische Zeile bleibt
        assertThrows(ReferenceRestrictedException.class, () -> repository.delete(client, withQuality.id()));
        assertEquals(1, countCheckElements(withQuality.id()));
        assertTrue(repository.findUnitNamesUsing(client, withQuality.id()).isEmpty());
        assertEquals(List.of("Auto Profile"), repository.findProfileNamesUsing(client, withQuality.id()));
        // fremder Mandant: nichts geloescht
        assertThrows(NotFoundException.class, () -> repository.delete(foreignClient, onlyAuto.id()));
        assertEquals(2, countCheckElements(onlyAuto.id()), "Mandantenfilter: fremder Mandant loescht keine Pruefmerkmale");
        // Sperrreihenfolge: haelt eine Nachfuehrung das KEY SHARE auf der Zuordnung, darf sie danach die automatische Zeile
        // aendern, obwohl die Loeschung wartet (sonst Deadlock 40P01: Loeschung haelt die Zeile und wartet auf die Zuordnung).
        try (var executor = Executors.newSingleThreadExecutor(); var follower = pool.getConnection()) {
            follower.setAutoCommit(false);
            try (var share = follower.prepareStatement("SELECT id FROM categorized_check_element_type WHERE id=? FOR KEY SHARE")) {
                share.setLong(1, onlyAuto.id());
                share.executeQuery().close();
            }
            var removal = executor.submit(() -> repository.delete(client, onlyAuto.id()));
            assertTrue(awaitLockWaiters("%categorized_check_element_type a%"), "die Loeschung wartet auf das KEY SHARE der Nachfuehrung");
            try (var statement = follower.createStatement()) {
                statement.execute("SET LOCAL statement_timeout = '3s'");
                org.junit.jupiter.api.Assertions.assertDoesNotThrow(() -> statement.executeUpdate(
                        "UPDATE check_element SET default_quantity=9 WHERE categorized_check_element_type_id=" + onlyAuto.id()
                                + " AND auto_created"),
                        "Nachfuehrung darf die automatische Zeile aendern, ohne auf die wartende Loeschung zu laufen (Deadlock-Freiheit)");
            }
            follower.commit();
            org.junit.jupiter.api.Assertions.assertDoesNotThrow(() -> removal.get(8, java.util.concurrent.TimeUnit.SECONDS),
                    "die Loeschung gelingt nach dem Ende der Nachfuehrung");
        }
        // (a) nur automatische Zeilen: die Zuordnung ist entfernt, die Zeilen sind verschwunden
        assertEquals(0, countCheckElements(onlyAuto.id()));
        assertTrue(repository.findByTypeNameKey(client, category.id(), CheckElementTypeName.lookupKey("Only Auto")).isEmpty());
        assertEquals(2, countCheckElements(mixed.id()), "andere Zuordnungen bleiben unberuehrt");
    }
    private static boolean awaitLockWaiters(String queryPattern) throws Exception {
        long deadline = System.nanoTime() + java.util.concurrent.TimeUnit.SECONDS.toNanos(5);
        while (System.nanoTime() < deadline) {
            try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                    "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE ?")) {
                statement.setString(1, queryPattern);
                try (var rows = statement.executeQuery()) { rows.next(); if (rows.getInt(1) > 0) return true; }
            }
            Thread.sleep(20);
        }
        return false;
    }

    private static void markAutoCreated(long checkElementId) throws SQLException { executeDelete("UPDATE check_element SET auto_created=true WHERE id=?", checkElementId); }

    private static int countCheckElements(long assignmentId) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT count(*) FROM check_element WHERE categorized_check_element_type_id=?")) {
            statement.setLong(1, assignmentId);
            try (var rows = statement.executeQuery()) { rows.next(); return rows.getInt(1); }
        }
    }
    private static DataSourcePort source() {
        return new DataSourcePort() {
            @Override public javax.sql.DataSource dataSource() { return pool; }
        };
    }

    private static long client(String prefix) {
        String unique = prefix + "-" + UUID.randomUUID();
        return new JdbcClientRepository(source()).create(unique, ClientName.lookupKey(unique), "category_type_it").id();
    }

    private static de.oopexpert.checkit.domain.schema.Category category(long clientId, String name) {
        return new JdbcCategoryRepository(source()).create(clientId, CategoryName.from(name), "category_type_it");
    }

    private static CheckElementType type(long clientId, String name) {
        return new JdbcCheckElementTypeRepository(source()).create(clientId, CheckElementTypeName.from(name), "m²", "category_type_it");
    }

    private static void insertInvalidImportance(long clientId, long categoryId, CheckElementType type) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("INSERT INTO categorized_check_element_type(check_schema_id,category_id,check_element_type_id,importance,created_by,updated_by) "
                        + "SELECT id,?,?,11,'actor','actor' FROM check_schema WHERE client_id=?")) {
            statement.setLong(1, categoryId);
            statement.setLong(2, type.id());
            statement.setLong(3, clientId);
            statement.executeUpdate();
        }
    }

    private static void deleteCategory(long categoryId) throws SQLException {
        executeDelete("DELETE FROM category WHERE id=?", categoryId);
    }

    private static void deleteType(long typeId) throws SQLException {
        executeDelete("DELETE FROM check_element_type WHERE id=?", typeId);
    }

    private static void executeDelete(String sql, long id) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, id);
            statement.executeUpdate();
        }
    }

    private static String sqlState(SqlAction action) throws SQLException {
        return assertThrows(SQLException.class, action::run).getSQLState();
    }

    private static void tryChange(long clientId, de.oopexpert.checkit.domain.schema.CategoryTypeAssignment assignment, int value,
            String actor, CountDownLatch start, AtomicInteger updated, AtomicInteger conflicts) {
        try {
            start.await();
            repository.change(clientId, assignment, Importance.rehydrate(value), Level.rehydrate(value + 1), actor, assignment.version());
            updated.incrementAndGet();
        } catch (VersionConflictException conflict) {
            conflicts.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(interrupted);
        }
    }

    @FunctionalInterface
    private interface SqlAction { void run() throws SQLException; }
}
