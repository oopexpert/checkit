package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestApplication;
import de.oopexpert.checkit.support.TestDatabase;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("integration")
class AuthApiIT {
    private static final String PASSWORD = "Dummy-Initial-Admin-Password-1";
    private static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    @Test void policiesAndAnonymousSessionArePublicAndLoginRequiresCsrf() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (TestApplication app = TestApplication.started(TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()))) {
            HttpResponse<String> policies = send(app.httpPort(), "GET", "/api/policies", null, null, null);
            assertEquals(200, policies.statusCode());
            assertTrue(policies.body().contains("\"minLength\":8"));

            HttpResponse<String> session = send(app.httpPort(), "GET", "/api/auth/session", null, null, null);
            assertEquals(200, session.statusCode());
            assertTrue(session.body().contains("\"authenticated\":false"));
            assertTrue(session.headers().allValues("set-cookie").stream().anyMatch(value -> value.startsWith("checkit_csrf=")));

            HttpResponse<String> rejected = send(app.httpPort(), "POST", "/api/auth/login", "{\"username\":\"security_admin\",\"password\":\"wrong\"}",
                    csrfCookie(session), null);
            assertEquals(403, rejected.statusCode());
            assertTrue(rejected.body().contains("CSRF_INVALID"));

            HttpResponse<String> badPassword = send(app.httpPort(), "POST", "/api/auth/login",
                    "{\"username\":\"security_admin\",\"password\":\"wrong\"}", csrfCookie(session), sessionToken(session.body()));
            assertEquals(401, badPassword.statusCode());
            assertTrue(badPassword.body().contains("LOGIN_FAILED"));
            assertFalse(badPassword.body().contains("wrong"));

            HttpResponse<String> success = send(app.httpPort(), "POST", "/api/auth/login",
                    "{\"username\":\"security_admin\",\"password\":\"" + PASSWORD + "\"}", csrfCookie(session), sessionToken(session.body()));
            assertEquals(200, success.statusCode());
            assertTrue(success.headers().allValues("set-cookie").stream().anyMatch(value -> value.startsWith("checkit_session=")
                    && value.contains("HttpOnly") && value.contains("SameSite=Strict")));
            assertFalse(success.body().contains(PASSWORD));
            assertFalse(success.body().contains("checkit_session="));
        }
    }

    @Test void temporaryLockoutUsesTheSameGenericFailureAsAnIncorrectPassword() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (TestApplication app = TestApplication.started(TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()))) {
            HttpResponse<String> session = send(app.httpPort(), "GET", "/api/auth/session", null, null, null);
            String csrfCookie = csrfCookie(session);
            String csrfToken = sessionToken(session.body());

            HttpResponse<String> lastIncorrectAttempt = null;
            for (int attempt = 0; attempt < 5; attempt++) {
                lastIncorrectAttempt = send(app.httpPort(), "POST", "/api/auth/login",
                        "{\"username\":\"security_admin\",\"password\":\"wrong\"}", csrfCookie, csrfToken);
                assertEquals(401, lastIncorrectAttempt.statusCode());
                assertTrue(lastIncorrectAttempt.body().contains("LOGIN_FAILED"));
            }

            HttpResponse<String> correctPasswordWhileLocked = send(app.httpPort(), "POST", "/api/auth/login",
                    "{\"username\":\"security_admin\",\"password\":\"" + PASSWORD + "\"}", csrfCookie, csrfToken);
            assertEquals(401, correctPasswordWhileLocked.statusCode());
            assertTrue(correctPasswordWhileLocked.body().contains("LOGIN_FAILED"));
            assertTrue(lastIncorrectAttempt.body().contains("LOGIN_FAILED"));
            assertTrue(correctPasswordWhileLocked.headers().allValues("set-cookie").stream()
                    .noneMatch(value -> value.matches(".*checkit_session=[^;\\s]+;.*")));
        }
    }

    private static HttpResponse<String> send(int port, String method, String path, String body, String csrfCookie, String token) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).timeout(Duration.ofSeconds(20));
        if (csrfCookie != null) request.header("Cookie", csrfCookie);
        if (token != null) request.header("X-CSRF-Token", token);
        if (method.equals("POST")) request.header("Origin", "http://localhost:18081").header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body));
        else request.GET();
        return CLIENT.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static String csrfCookie(HttpResponse<String> response) {
        return response.headers().allValues("set-cookie").stream().filter(value -> value.startsWith("checkit_csrf="))
                .map(value -> value.substring(0, value.indexOf(';'))).findFirst().orElseThrow();
    }

    private static String sessionToken(String body) {
        return body.substring(body.indexOf("\"csrfToken\":\"") + 13, body.indexOf('"', body.indexOf("\"csrfToken\":\"") + 13));
    }
}
