package de.oopexpert.checkit.bootstrap;

import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestApplication;
import de.oopexpert.checkit.support.TestDatabase;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("integration")
class StartupOrderIT {
    @Test void flywayAndSecuritySchemaBothExistBeforeHttpIsAcceptingRequests() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (TestApplication application = TestApplication.started(
                TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()))) {
            assertTrue(application.httpPort() > 0);
            try (Connection connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                    Statement statement = connection.createStatement();
                    ResultSet tables = statement.executeQuery("SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('flyway_schema_history','sec_users')")) {
                tables.next();
                assertTrue(tables.getInt(1) == 2);
            }
        }
    }
}
