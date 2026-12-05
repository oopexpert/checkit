package de.oopexpert.checkit.bootstrap;

import static org.junit.jupiter.api.Assertions.assertEquals;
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
class SeedAdminIT {
    private static final String INITIAL_PASSWORD = "Dummy-Initial-Admin-Password-1";

    @Test void seedsExactlyOneFixedAdminAndDoesNotReplaceCredentialsOnRestart() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        var settings = TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password());
        try (TestApplication first = TestApplication.started(settings)) {
            assertEquals(1, countAdmins(database));
            assertTrue(hasSecuritySchema(database));
        }
        try (TestApplication second = TestApplication.started(settings)) {
            assertEquals(1, countAdmins(database));
            assertTrue(hasSecuritySchema(database));
            assertTrue(canLogin(second.httpPort(), INITIAL_PASSWORD));
        }
    }

    private static int countAdmins(TestDatabase database) throws Exception {
        try (Connection connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                Statement statement = connection.createStatement();
                ResultSet rows = statement.executeQuery("SELECT count(*) FROM sec_users WHERE name='security_admin'")) {
            rows.next();
            return rows.getInt(1);
        }
    }

    private static boolean hasSecuritySchema(TestDatabase database) throws Exception {
        try (Connection connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                Statement statement = connection.createStatement();
                ResultSet rows = statement.executeQuery("SELECT count(*) FROM sec_schema_version")) {
            return rows.next();
        }
    }

    private static boolean canLogin(int port, String password) throws Exception {
        var client = java.net.http.HttpClient.newHttpClient();
        var base = "http://127.0.0.1:" + port;
        var session = client.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(base + "/api/auth/session")).GET().build(),
                java.net.http.HttpResponse.BodyHandlers.ofString());
        String csrfCookie = session.headers().allValues("set-cookie").stream().filter(value -> value.startsWith("checkit_csrf="))
                .map(value -> value.substring(0, value.indexOf(';'))).findFirst().orElseThrow();
        String token = session.body().replaceAll(".*\\\"csrfToken\\\":\\\"([^\\\"]+)\\\".*", "$1");
        var request = java.net.http.HttpRequest.newBuilder(java.net.URI.create(base + "/api/auth/login"))
                .header("Content-Type", "application/json").header("Origin", "http://localhost:18081")
                .header("Cookie", csrfCookie).header("X-CSRF-Token", token)
                .POST(java.net.http.HttpRequest.BodyPublishers.ofString("{\"username\":\"security_admin\",\"password\":\"" + password + "\"}"))
                .build();
        return client.send(request, java.net.http.HttpResponse.BodyHandlers.ofString()).statusCode() == 200;
    }
}
