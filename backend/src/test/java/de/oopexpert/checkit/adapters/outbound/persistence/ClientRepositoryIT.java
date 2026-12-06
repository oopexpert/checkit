package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.ClientAlreadyExistsException;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("integration")
class ClientRepositoryIT {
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

    @Test void loadingPersistedNameDoesNotReapplyCurrentValidationRules() throws SQLException {
        Fixture fixture = fixture();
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

    private static void tryCreate(ClientRepositoryPort repository, AtomicInteger created, AtomicInteger conflicts) {
        try {
            repository.create("Acme", "acme", "security_admin");
            created.incrementAndGet();
        } catch (ClientAlreadyExistsException duplicate) {
            conflicts.incrementAndGet();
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
}
