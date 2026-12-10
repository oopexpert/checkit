package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.ClientAlreadyExistsException;
import de.oopexpert.checkit.domain.ClientNotEmptyException;
import de.oopexpert.checkit.domain.ClientContentCounts;
import de.oopexpert.checkit.domain.CategoryName;
import de.oopexpert.checkit.domain.CheckElementTypeName;
import de.oopexpert.checkit.domain.UnitUnderTestName;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.VersionConflictException;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.CountDownLatch;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/** Integrationsrisiko: PostgreSQL muss Updates, Audit-Stempel, Versionskaskaden, transaktionalen Rollback und Sperren korrekt abbilden. */
@Tag("integration")
class ClientRepositoryIT {
    @Test void findByIdsReturnsOnlyMatchingClientsAndAcceptsEmptyInput() {
        Fixture fixture = fixture();
        var first = fixture.repository.create("Acme", "acme", "security_admin");
        var second = fixture.repository.create("Beta", "beta", "security_admin");

        assertEquals(List.of(first, second), fixture.repository.findByIds(List.of(second.id(), first.id(), 999L)).stream()
                .sorted(java.util.Comparator.comparingLong(de.oopexpert.checkit.domain.Client::id)).toList());
        assertTrue(fixture.repository.findByIds(List.of()).isEmpty());
        fixture.close();
    }

    @Test void writesClientAndSchemaStampsInOneTransactionAndDeletesBoth() throws SQLException {
        Fixture fixture = fixture();
        var client = fixture.repository.create("Acme", "acme", "security_admin");
        assertEquals("Acme", fixture.repository.findByNameKey("acme").orElseThrow().name().value());
        assertEquals(1, count(fixture.database, "client"));
        assertEquals(1, count(fixture.database, "check_schema"));
        assertTrue(stampsExist(fixture.database));
        fixture.repository.delete(client.id());
        assertEquals(0, count(fixture.database, "client"));
        assertEquals(0, count(fixture.database, "check_schema"));

        try (var connection = DriverManager.getConnection(fixture.database.jdbcUrl(), fixture.database.user(), fixture.database.password());
                var statement = connection.prepareStatement(
                        "INSERT INTO client (name, name_key, created_by, updated_by) VALUES (?, ?, ?, ?)")) {
            statement.setString(1, ".");
            statement.setString(2, ".");
            statement.setString(3, "security_admin");
            statement.setString(4, "security_admin");
            statement.executeUpdate();
        }
        assertEquals(".", fixture.repository.findByNameKey(".").orElseThrow().name().value());
        assertEquals(".", fixture.repository.findAll().getFirst().name().value());
        fixture.close();
    }

    @Test void uniqueIndexMapsConflictAndConcurrentRaceToDomainConflict() throws Exception {
        Fixture fixture = fixture();
        fixture.repository.create("Acme", "acme", "security_admin");
        assertThrows(ClientAlreadyExistsException.class,
                () -> fixture.repository.create("ACME", "acme", "security_admin"));

        Fixture race = fixture();
        AtomicInteger created = new AtomicInteger();
        AtomicInteger conflicts = new AtomicInteger();
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> tryCreate(race.repository, created, conflicts));
            var second = executor.submit(() -> tryCreate(race.repository, created, conflicts));
            first.get();
            second.get();
        }
        assertEquals(1, created.get());
        assertEquals(1, conflicts.get());
        assertEquals(1, count(race.database, "client"));
        assertEquals(1, count(race.database, "check_schema"));
        fixture.close();
        race.close();
    }

    @Test void versionedRenameHandlesConcurrencyCollisionsAndAuditStamps() throws Exception {
        Fixture fixture = fixture();
        var firstClient = fixture.repository.create("First", "first", "security_admin");
        var before = auditStamps(fixture.database, firstClient.id());
        AtomicInteger renamed = new AtomicInteger();
        AtomicInteger versionConflicts = new AtomicInteger();
        java.util.concurrent.CopyOnWriteArrayList<Long> versions = new java.util.concurrent.CopyOnWriteArrayList<>();
        CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> tryRename(fixture.repository, firstClient.id(), "One", "one", start,
                    renamed, versionConflicts, versions));
            var second = executor.submit(() -> tryRename(fixture.repository, firstClient.id(), "Two", "two", start,
                    renamed, versionConflicts, versions));
            start.countDown();
            first.get();
            second.get();
        }
        assertEquals(1, renamed.get(), "returned versions=" + versions);
        assertEquals(1, versionConflicts.get());
        assertEquals(1, fixture.repository.findById(firstClient.id()).orElseThrow().version());
        var after = auditStamps(fixture.database, firstClient.id());
        assertEquals("security_admin", after.updatedBy());
        assertTrue(after.updatedAt().after(before.createdAt()), "updated_at must advance beyond created_at");
        assertTrue(after.updatedAt().after(before.updatedAt()), "updated_at must advance after a rename");

        fixture.repository.create("Taken", "taken", "security_admin");
        var current = fixture.repository.findById(firstClient.id()).orElseThrow();
        assertThrows(ClientAlreadyExistsException.class,
                () -> fixture.repository.rename(current.id(), "Taken", "taken", "security_admin", current.version()));

        Fixture collision = fixture();
        var left = collision.repository.create("Left", "left", "security_admin");
        var right = collision.repository.create("Right", "right", "security_admin");
        AtomicInteger collisionRenames = new AtomicInteger();
        AtomicInteger collisionConflicts = new AtomicInteger();
        CountDownLatch collisionStart = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> tryCollisionRename(collision.repository, left.id(), collisionStart,
                    collisionRenames, collisionConflicts));
            var second = executor.submit(() -> tryCollisionRename(collision.repository, right.id(), collisionStart,
                    collisionRenames, collisionConflicts));
            collisionStart.countDown();
            first.get();
            second.get();
        }
        assertEquals(1, collisionRenames.get());
        assertEquals(1, collisionConflicts.get());

        var auditedClient = fixture.repository.create("Original", "original", "security_admin");
        var auditBefore = auditStamps(fixture.database, auditedClient.id());
        var auditedRename = fixture.repository.rename(auditedClient.id(), "Renamed", "renamed", "other_admin",
                auditedClient.version());
        var auditAfter = auditStamps(fixture.database, auditedClient.id());
        assertEquals("other_admin", auditAfter.updatedBy());
        assertTrue(auditAfter.updatedAt().after(auditBefore.createdAt()), "updated_at must advance beyond created_at");
        assertTrue(auditAfter.updatedAt().after(auditBefore.updatedAt()), "updated_at must advance after a rename");
        assertEquals(1, auditedRename.version());

        var sameVersionClient = fixture.repository.create("Same Version First", "same-version-first", "security_admin");
        AtomicInteger versionedRenames = new AtomicInteger();
        AtomicInteger versionedConflicts = new AtomicInteger();
        CountDownLatch versionedStart = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> tryVersionedRename(fixture.repository, sameVersionClient.id(), "Version One",
                    versionedStart, versionedRenames, versionedConflicts));
            var second = executor.submit(() -> tryVersionedRename(fixture.repository, sameVersionClient.id(), "Version Two",
                    versionedStart, versionedRenames, versionedConflicts));
            versionedStart.countDown();
            first.get();
            second.get();
        }
        assertEquals(1, versionedRenames.get());
        assertEquals(1, versionedConflicts.get(), "UPDATE must reject a second write with the stale expected version");
        assertThrows(NotFoundException.class,
                () -> fixture.repository.rename(auditedClient.id() + 100, "Missing", "missing", "other_admin", 0));
        assertThrows(VersionConflictException.class,
                () -> fixture.repository.rename(auditedClient.id(), "Stale", "stale", "other_admin", 0));
        fixture.close();
        collision.close();
    }

    @Test
    void contentCountsAndDeletionRollBackOnRestrictAndKeepLog() throws Exception {
        Fixture fixture = fixture();
        var client = fixture.repository.create("Delete Client", "delete-client", "security_admin");
        var categories = new JdbcCategoryRepository(source(fixture));
        var types = new JdbcCheckElementTypeRepository(source(fixture));
        var units = new JdbcUnitUnderTestRepository(source(fixture));
        var profiles = new JdbcCheckProfileRepository(source(fixture));
        var category = categories.create(client.id(), CategoryName.from("Category"), "actor");
        types.create(client.id(), CheckElementTypeName.from("Type"), "unit", "actor");
        units.create(client.id(), category.id(), UnitUnderTestName.from("Unit"), "actor");
        profiles.create(client.id(), de.oopexpert.checkit.domain.CheckProfileName.from("Inspection Profile"), "actor");
        assertEquals(new ClientContentCounts(1, 1, 1, 1), fixture.repository.countContent(client.id()));

        var profileOnlyClient = fixture.repository.create("Profile Only", "profile-only", "actor");
        profiles.create(profileOnlyClient.id(), de.oopexpert.checkit.domain.CheckProfileName.from("Restrict Profile"), "actor");
        try (var connection = fixture.pool.getConnection()) {
            connection.setAutoCommit(false);
            SQLException restricted = assertThrows(SQLException.class, () -> {
                try (var statement = connection.prepareStatement("DELETE FROM check_schema WHERE client_id=?")) {
                    statement.setLong(1, profileOnlyClient.id());
                    statement.executeUpdate();
                }
            });
            assertEquals("23001", restricted.getSQLState());
            connection.rollback();
        }

        String table = "it_ref_" + UUID.randomUUID().toString().replace("-", "");
        createClientRestrictTable(fixture, table, client.id());
        try {
            deleteContent(fixture, client.id());
            deleteProfiles(fixture, client.id());
            ClientNotEmptyException restricted = assertThrows(ClientNotEmptyException.class,
                    () -> fixture.repository.deleteWithSchema(client.id()));
            assertTrue(restricted.counts().isEmpty(), "RESTRICT-Neuzaehlung nach Entfernen des Profils liefert Nullzaehler");
            assertTrue(clientExists(fixture, client.id()));
            assertTrue(schemaExists(fixture, client.id()));

            dropClientRestrictTable(fixture, table);
            insertAssignmentLog(fixture, client.id());
            fixture.repository.deleteWithSchema(client.id());
            assertFalse(clientExists(fixture, client.id()));
            assertFalse(schemaExists(fixture, client.id()));
            assertEquals(1, count(fixture.database, "assignment_log"));
            assertEquals("delete-client", fixture.repository.create("Delete Client", "delete-client", "actor").name().key());
        } finally {
            dropClientRestrictTable(fixture, table);
            fixture.close();
        }
    }

    @Test
    void deletionWaitsForConcurrentCategoryInsertAndRecounts() throws Exception {
        Fixture fixture = fixture();
        var client = fixture.repository.create("Race Client", "race-client", "actor");
        try (var executor = Executors.newFixedThreadPool(2);
                var insertConnection = fixture.pool.getConnection()) {
            insertConnection.setAutoCommit(false);
            try {
                try (var insert = insertConnection.prepareStatement(
                        "INSERT INTO category(check_schema_id,name,name_key,created_by,updated_by) "
                                + "SELECT id,'Race','race','actor','actor' FROM check_schema WHERE client_id=?")) {
                    insert.setLong(1, client.id());
                    assertEquals(1, insert.executeUpdate());
                }
                var deletion = executor.submit(() -> assertThrows(ClientNotEmptyException.class,
                        () -> fixture.repository.deleteWithSchema(client.id())));
                assertTrue(awaitClientDeleteLockWait(fixture), "DELETE muss nachweislich auf den Client/Schema-Lock warten");
                insertConnection.commit();
                assertEquals(new ClientContentCounts(1, 0, 0, 0), deletion.get(5, TimeUnit.SECONDS).counts());
            } finally {
                if (!insertConnection.getAutoCommit()) insertConnection.rollback();
            }
        } finally {
            fixture.close();
        }
    }

    @Test
    void clientDeletionRemovesRemainingReleasesAndRollsBack() throws Exception {
        Fixture fixture = fixture();
        var client = fixture.repository.create("Release Client", "release-client", "actor");
        var profile = new JdbcCheckProfileRepository(source(fixture)).create(client.id(),
                de.oopexpert.checkit.domain.CheckProfileName.from("Released"), "actor");
        var releaseRepository = new JdbcProfileReleaseRepository(source(fixture));
        releaseRepository.freeze(client.id(), profile.id(), "actor");
        var otherClient = fixture.repository.create("Other Release Client", "other-release-client", "actor");
        var otherProfile = new JdbcCheckProfileRepository(source(fixture)).create(otherClient.id(),
                de.oopexpert.checkit.domain.CheckProfileName.from("Other Released"), "actor");
        releaseRepository.freeze(otherClient.id(), otherProfile.id(), "actor");
        long releaseId = queryLong(fixture, "SELECT id FROM profile_release WHERE origin_profile_id=?", profile.id());
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(
                "DELETE FROM check_profile WHERE id=?")) {
            statement.setLong(1, profile.id());
            assertEquals(1, statement.executeUpdate());
        }

        String table = "it_release_client_ref_" + UUID.randomUUID().toString().replace("-", "");
        try (var connection = fixture.pool.getConnection(); var statement = connection.createStatement()) {
            statement.execute("CREATE TABLE " + table + " (client_id bigint NOT NULL REFERENCES client(id) ON DELETE RESTRICT)");
        }
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO " + table + "(client_id) VALUES (?)")) {
            statement.setLong(1, client.id());
            statement.executeUpdate();
        }
        try {
            ClientNotEmptyException blocked = assertThrows(ClientNotEmptyException.class,
                    () -> fixture.repository.deleteWithSchema(client.id()));
            assertTrue(blocked.counts().isEmpty(), "Versionen sind kein Inhalt und kein Blockadegrund");
            assertTrue(clientExists(fixture, client.id()));
            assertEquals(2, count(fixture.database, "profile_release"));
            assertEquals(2, count(fixture.database, "schema_release"));
        } finally {
            try (var connection = fixture.pool.getConnection(); var statement = connection.createStatement()) {
                statement.execute("DROP TABLE IF EXISTS " + table);
            }
        }

        fixture.repository.deleteWithSchema(client.id());
        assertFalse(clientExists(fixture, client.id()));
        assertEquals(1, count(fixture.database, "profile_release"), "Versionen des anderen Mandanten bleiben");
        assertEquals(1, count(fixture.database, "schema_release"), "Schema-Stand des anderen Mandanten bleibt");
        assertTrue(clientExists(fixture, otherClient.id()));
        assertTrue(releaseId > 0);
        fixture.close();
    }

    private static long queryLong(Fixture fixture, String sql, long id) throws SQLException {
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, id);
            try (var row = statement.executeQuery()) { assertTrue(row.next()); return row.getLong(1); }
        }
    }

    private static DataSourcePort source(Fixture fixture) {
        return new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return fixture.pool; } };
    }

    private static boolean clientExists(Fixture fixture, long clientId) throws SQLException {
        return exists(fixture, "SELECT 1 FROM client WHERE id=?", clientId);
    }

    private static boolean schemaExists(Fixture fixture, long clientId) throws SQLException {
        return exists(fixture, "SELECT 1 FROM check_schema WHERE client_id=?", clientId);
    }

    private static boolean exists(Fixture fixture, String sql, long id) throws SQLException {
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, id);
            try (var row = statement.executeQuery()) { return row.next(); }
        }
    }

    private static void createClientRestrictTable(Fixture fixture, String table, long clientId) throws SQLException {
        try (var connection = fixture.pool.getConnection(); var statement = connection.createStatement()) {
            statement.execute("CREATE TABLE " + table + " (client_id bigint NOT NULL REFERENCES client(id) ON DELETE RESTRICT)");
        }
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO " + table + "(client_id) VALUES (?)")) {
            statement.setLong(1, clientId);
            statement.executeUpdate();
        }
    }

    private static void dropClientRestrictTable(Fixture fixture, String table) throws SQLException {
        try (var connection = fixture.pool.getConnection(); var statement = connection.createStatement()) {
            statement.execute("DROP TABLE IF EXISTS " + table);
        }
    }

    private static void deleteContent(Fixture fixture, long clientId) throws SQLException {
        for (String table : List.of("categorized_check_element_type", "unit_under_test", "check_element_type", "category")) {
            try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(
                    "DELETE FROM " + table + " WHERE check_schema_id=(SELECT id FROM check_schema WHERE client_id=?)")) {
                statement.setLong(1, clientId);
                statement.executeUpdate();
            }
        }
    }

    private static void deleteProfiles(Fixture fixture, long clientId) throws SQLException {
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(
                "DELETE FROM check_profile p USING check_schema s WHERE p.check_schema_id=s.id AND s.client_id=?")) {
            statement.setLong(1, clientId);
            statement.executeUpdate();
        }
    }

    private static void insertAssignmentLog(Fixture fixture, long clientId) throws SQLException {
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO assignment_log(actor_username,client_id,client_name,target_username,role,action,outcome) "
                        + "VALUES('actor',?,'Delete Client','target','MANAGER','ASSIGN','SUCCESS')")) {
            statement.setLong(1, clientId);
            statement.executeUpdate();
        }
    }

    private static boolean awaitClientDeleteLockWait(Fixture fixture) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (System.nanoTime() < deadline) {
            try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(
                    "SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' "
                            + "AND query LIKE '%FOR UPDATE OF c, s%'")) {
                try (var row = statement.executeQuery()) { if (row.next()) return true; }
            }
            Thread.sleep(20);
        }
        return false;
    }

    private static AuditStamps auditStamps(TestDatabase database, long clientId) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement(
                        "SELECT created_at, updated_by, updated_at FROM client WHERE id = ?")) {
            statement.setLong(1, clientId);
            try (var row = statement.executeQuery()) {
                assertTrue(row.next());
                return new AuditStamps(row.getTimestamp("created_at"), row.getString("updated_by"),
                        row.getTimestamp("updated_at"));
            }
        }
    }

    private static void tryCreate(ClientRepositoryPort repository, AtomicInteger created, AtomicInteger conflicts) {
        try {
            repository.create("Acme", "acme", "security_admin");
            created.incrementAndGet();
        } catch (ClientAlreadyExistsException duplicate) {
            conflicts.incrementAndGet();
        }
    }

    private static void tryRename(ClientRepositoryPort repository, long id, String name, String key, CountDownLatch start,
            AtomicInteger renamed, AtomicInteger conflicts, java.util.List<Long> versions) {
        try {
            start.await();
            versions.add(repository.rename(id, name, key, "security_admin", 0).version());
            renamed.incrementAndGet();
        } catch (de.oopexpert.checkit.domain.VersionConflictException conflict) {
            conflicts.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(interrupted);
        }
    }

    private static void tryCollisionRename(ClientRepositoryPort repository, long id, CountDownLatch start,
            AtomicInteger renamed, AtomicInteger conflicts) {
        try {
            start.await();
            repository.rename(id, "Shared", "shared", "security_admin", 0);
            renamed.incrementAndGet();
        } catch (ClientAlreadyExistsException conflict) {
            conflicts.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(interrupted);
        }
    }

    private static void tryVersionedRename(ClientRepositoryPort repository, long id, String name, CountDownLatch start,
            AtomicInteger renamed, AtomicInteger conflicts) {
        try {
            start.await();
            repository.rename(id, name, name.toLowerCase(), "security_admin", 0);
            renamed.incrementAndGet();
        } catch (VersionConflictException conflict) {
            conflicts.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(interrupted);
        }
    }

    private static Fixture fixture() {
        TestDatabase database = SharedPostgres.newDatabase();
        var config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(4);
        var pool = new com.zaxxer.hikari.HikariDataSource(config);
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").load().migrate();
        var port = new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return pool; } };
        return new Fixture(database, pool, new JdbcClientRepository(port));
    }

    private static int count(TestDatabase database, String table) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.createStatement(); var row = statement.executeQuery("SELECT count(*) FROM " + table)) {
            row.next();
            return row.getInt(1);
        }
    }

    private static boolean stampsExist(TestDatabase database) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.createStatement();
                var row = statement.executeQuery("SELECT created_by, updated_by, created_at, updated_at, version FROM client")) {
            return row.next() && row.getString(1).equals("security_admin") && row.getString(2).equals("security_admin")
                    && row.getTimestamp(3) != null && row.getTimestamp(4) != null && row.getLong(5) == 0;
        }
    }

    private record Fixture(TestDatabase database, com.zaxxer.hikari.HikariDataSource pool, ClientRepositoryPort repository)
            implements AutoCloseable {
        @Override public void close() { pool.close(); }
    }

    private record AuditStamps(java.sql.Timestamp createdAt, String updatedBy, java.sql.Timestamp updatedAt) { }
}
