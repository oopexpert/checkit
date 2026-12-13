package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AssignmentLogPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Action;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Outcome;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Role;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("integration")
class AssignmentLogRepositoryIT {
    @Test
    void entrySurvivesClientAndUserDeletion() throws SQLException {
        Fixture fixture = fixture();
        long clientId = createClient(fixture.database);
        fixture.repository.insert(entry(clientId, "Acme", "deleted-user"));

        try (var connection = DriverManager.getConnection(fixture.database.jdbcUrl(), fixture.database.user(), fixture.database.password());
                var statement = connection.prepareStatement("DELETE FROM client WHERE id = ?")) {
            statement.setLong(1, clientId);
            assertEquals(1, statement.executeUpdate());
        }

        assertEquals(List.of("Acme:deleted-user"), snapshots(fixture.database));
        assertFalse(hasForeignKey(fixture.database));
        fixture.close();
    }

    @Test
    void storesOnlyDocumentedColumns() throws SQLException {
        Fixture fixture = fixture();
        fixture.repository.insert(entry(null, "Acme", "inspector"));

        assertEquals(List.of("action", "actor_username", "client_id", "client_name", "occurred_at",
                "outcome", "reason", "role", "target_username"), columns(fixture.database));
        assertNotNull(snapshots(fixture.database).getFirst());
        fixture.close();
    }

    @Test
    void rejectsUnknownRoleActionOutcome() throws SQLException {
        Fixture fixture = fixture();

        assertCheckViolation(fixture, "UNKNOWN", "ASSIGN", "SUCCESS", null);
        assertCheckViolation(fixture, "MANAGER", "UNKNOWN", "SUCCESS", null);
        assertCheckViolation(fixture, "MANAGER", "ASSIGN", "UNKNOWN", "CODE");
        assertCheckViolation(fixture, "MANAGER", "ASSIGN", "SUCCESS", "NOT_ALLOWED");
        assertTrue(hasIndex(fixture.database));
        fixture.close();
    }

    private static void assertCheckViolation(Fixture fixture, String role, String action, String outcome, String reason)
            throws SQLException {
        SQLException failure = assertThrows(SQLException.class, () -> {
            try (var connection = DriverManager.getConnection(fixture.database.jdbcUrl(), fixture.database.user(), fixture.database.password());
                    var statement = connection.prepareStatement("""
                            INSERT INTO assignment_log (actor_username, client_name, target_username, role, action, outcome, reason)
                            VALUES ('actor', 'Acme', 'target', ?, ?, ?, ?)
                            """)) {
                statement.setString(1, role);
                statement.setString(2, action);
                statement.setString(3, outcome);
                statement.setString(4, reason);
                statement.executeUpdate();
            }
        });
        assertEquals("23514", failure.getSQLState());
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
        DataSourcePort source = new DataSourcePort() {
            @Override public javax.sql.DataSource dataSource() { return pool; }
        };
        return new Fixture(database, pool, new JdbcAssignmentLogRepository(source));
    }

    private static AssignmentLogEntry entry(Long clientId, String name, String target) {
        return entry(clientId, name, target, "INSPECTOR", "ASSIGN", "SUCCESS", null);
    }

    private static AssignmentLogEntry entry(Long clientId, String name, String target, String role, String action,
            String outcome, String reason) {
        return new AssignmentLogEntry(Instant.parse("2026-12-06T12:00:00Z"), "security_admin", clientId, name,
                target, Role.valueOf(role), Action.valueOf(action), Outcome.valueOf(outcome), reason);
    }

    private static long createClient(TestDatabase database) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement(
                        "INSERT INTO client (name, name_key, created_by, updated_by) VALUES ('Acme', 'acme', 'security_admin', 'security_admin') RETURNING id");
                var row = statement.executeQuery()) {
            row.next();
            return row.getLong(1);
        }
    }

    private static List<String> snapshots(TestDatabase database) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.createStatement();
                var rows = statement.executeQuery("SELECT client_name, target_username FROM assignment_log ORDER BY occurred_at, target_username")) {
            java.util.ArrayList<String> result = new java.util.ArrayList<>();
            while (rows.next()) result.add(rows.getString(1) + ":" + rows.getString(2));
            return result;
        }
    }

    private static List<String> columns(TestDatabase database) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement(
                        "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'assignment_log' ORDER BY column_name");
                var rows = statement.executeQuery()) {
            java.util.ArrayList<String> result = new java.util.ArrayList<>();
            while (rows.next()) result.add(rows.getString(1));
            return result;
        }
    }

    private static boolean hasForeignKey(TestDatabase database) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement(
                        "SELECT count(*) FROM information_schema.table_constraints WHERE table_schema = 'public' AND table_name = 'assignment_log' AND constraint_type = 'FOREIGN KEY'");
                var rows = statement.executeQuery()) {
            rows.next();
            return rows.getInt(1) > 0;
        }
    }

    private static boolean hasIndex(TestDatabase database) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement(
                        "SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'assignment_log' AND indexname = 'ix_assignment_log_client_occurred_at'");
                var rows = statement.executeQuery()) {
            return rows.next() && rows.getString(1).contains("(client_id, occurred_at)");
        }
    }

    private record Fixture(TestDatabase database, com.zaxxer.hikari.HikariDataSource pool, AssignmentLogPort repository)
            implements AutoCloseable {
        @Override public void close() { pool.close(); }
    }
}
