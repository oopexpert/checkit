package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestApplication;
import de.oopexpert.checkit.support.TestDatabase;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.junit.jupiter.api.MethodOrderer;

/** Integrationsrisiko: Flyway-Historie und V21 normalisieren vorhandene PostgreSQL-Prüfmerkmal-Einträge vor dem CHECK. */
@Tag("integration")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class FlywayMigrationsIT {

    /** Flyway wandelt den Unterstrich der Beschreibung in ein Leerzeichen. */
    private static final String V1 = "1:app metadata:true";
    private static final String V2 = "2:authority ref:true";
    private static final String V4 = "4:client:true";
    private static final String V5 = "5:assignment log:true";
    private static final String V6 = "6:category:true";
    private static final String V7 = "7:check element type:true";
    private static final String V8 = "8:unit under test:true";
    private static final String V9 = "9:categorized check element type:true";
    private static final String V10 = "10:check element:true";
    private static final String V11 = "11:check profile:true";
    private static final String V12 = "12:quality element type:true";
    private static final String V13 = "13:quality element:true";
    private static final String V14 = "14:check element max value decimal:true";
    private static final String V15 = "15:schema release:true";
    private static final String V16 = "16:profile release:true";
    private static final String V17 = "17:check element default quantity:true";
    private static final String V18 = "18:check record:true";
    private static final String V19 = "19:check item rating:true";
    private static final String V20 = "20:check rating reason:true";
    private static final String V21 = "21:check item reason exclusive:true";
    private static final String V22 = "22:check unit exclusion:true";
    private static final String V23 = "23:positive check item quantity:true";
    private static final String V24 = "24:assignment log role associate:true";
    private static final String V25 = "25:check rating comment:true";
    private static final String V26 = "26:assignment level:true";
    private static final String V27 = "27:check element auto created:true";

    @Test
    void firstStartAppliesV1AndSecondStartAppliesNothing() throws SQLException {
        TestDatabase database = SharedPostgres.newDatabase();
        assertEquals(List.of(), publicTables(database));

        try (TestApplication first = TestApplication.started(settings(database))) {
            assertEquals(List.of(V1, V2, V4, V5, V6, V7, V8, V9, V10, V11, V12, V13, V14, V15, V16, V17, V18, V19, V20, V21, V22, V23, V24, V25, V26, V27), history(database));
            assertRenamedDefaultQuantityColumnsAndValues(database);
            assertEquals(List.of("schema.origin=checkit"), metadata(database));
        }

        try (TestApplication second = TestApplication.started(settings(database))) {
            assertEquals(List.of(V1, V2, V4, V5, V6, V7, V8, V9, V10, V11, V12, V13, V14, V15, V16, V17, V18, V19, V20, V21, V22, V23, V24, V25, V26, V27), history(database), "Migrationen werden nicht erneut angewandt");
            assertEquals(List.of("schema.origin=checkit"), metadata(database), "keine doppelte Zeile");
        }
        assertEquals(true, publicTables(database).containsAll(List.of("app_metadata", "authority_ref", "client", "check_schema",
                  "assignment_log", "category", "check_element_type", "unit_under_test", "categorized_check_element_type", "check_element", "check_profile", "quality_element_type", "quality_element",
                 "schema_release", "release_category", "release_check_element_type", "release_categorized_check_element_type", "release_unit_under_test", "release_check_element",
                   "profile_release", "release_quality_element_type", "release_quality_element", "check_record", "check_item", "check_rating", "check_unit_exclusion",
                "flyway_schema_history", "sec_users", "sec_schema_version")));
    }

    /** Das CHECK-Constraint muss die neue Rolle auf realer PostgreSQL akzeptieren und unbekannte Werte weiterhin ablehnen. */
    @Test
    void assignmentLogAcceptsAssociateRoleAndRejectsUnknownRole() throws SQLException {
        TestDatabase database = SharedPostgres.newDatabase();
        com.zaxxer.hikari.HikariConfig config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(2);
        try (com.zaxxer.hikari.HikariDataSource dataSource = new com.zaxxer.hikari.HikariDataSource(config)) {
            org.flywaydb.core.Flyway.configure().dataSource(dataSource).locations("classpath:db/migration").load().migrate();
            assertEquals(1, executeUpdate(database, "INSERT INTO assignment_log "
                    + "(actor_username, client_name, target_username, role, action, outcome) "
                    + "VALUES ('admin', 'Acme', 'member', 'ASSOCIATE', 'ASSIGN', 'SUCCESS')"));
            SQLException failure = assertThrows(SQLException.class, () -> executeUpdate(database, "INSERT INTO assignment_log "
                    + "(actor_username, client_name, target_username, role, action, outcome) "
                    + "VALUES ('admin', 'Acme', 'member', 'UNKNOWN', 'ASSIGN', 'SUCCESS')"));
            assertTrue(failure.getMessage().contains("ck_assignment_log_role"), failure.getMessage());
        }
    }

    private static int executeUpdate(TestDatabase database, String sql) throws SQLException {
        try (Connection connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                Statement statement = connection.createStatement()) {
            return statement.executeUpdate(sql);
        }
    }

    private static void assertRenamedDefaultQuantityColumnsAndValues(TestDatabase database) throws SQLException {
        assertEquals(List.of("check_element.default_quantity", "release_check_element.default_quantity"),
                query(database, "SELECT table_name || '.' || column_name FROM information_schema.columns "
                        + "WHERE table_schema='public' AND table_name IN ('check_element','release_check_element') "
                        + "AND column_name IN ('default_quantity','max_value') ORDER BY table_name, column_name", rs -> rs.getString(1)));
        assertEquals(List.of("ck_check_element_default_quantity"), query(database,
                "SELECT conname FROM pg_constraint WHERE conrelid='check_element'::regclass AND conname LIKE 'ck_check_element_%'",
                rs -> rs.getString(1)));
        assertEquals(List.of(), query(database, "SELECT table_name || '.' || column_name FROM information_schema.columns "
                + "WHERE table_schema='public' AND table_name IN ('check_element','release_check_element') AND column_name='max_value'",
                rs -> rs.getString(1)));
    }

    private static java.util.Map<String, String> settings(TestDatabase database) {
        return TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password());
    }

    private static List<String> publicTables(TestDatabase database) throws SQLException {
        return query(database, "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1",
                rs -> rs.getString(1));
    }

    private static List<String> history(TestDatabase database) throws SQLException {
        return query(database, "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank",
                rs -> rs.getString(1) + ":" + rs.getString(2) + ":" + rs.getBoolean(3));
    }

    private static List<String> metadata(TestDatabase database) throws SQLException {
        return query(database, "SELECT key, value FROM app_metadata ORDER BY key",
                rs -> rs.getString(1) + "=" + rs.getString(2));
    }

    private interface RowMapper {
        String map(ResultSet resultSet) throws SQLException;
    }

    private static List<String> query(TestDatabase database, String sql, RowMapper mapper) throws SQLException {
        List<String> rows = new ArrayList<>();
        try (Connection connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                Statement statement = connection.createStatement();
                ResultSet resultSet = statement.executeQuery(sql)) {
            while (resultSet.next()) {
                rows.add(mapper.map(resultSet));
            }
        }
        return rows;
    }
}
