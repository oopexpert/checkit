package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.ClientAlreadyExistsException;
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

/** Integrationsrisiko: PostgreSQL muss versionierte Updates, Unique-Index-Races und Audit-Stempel atomar abbilden. */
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
