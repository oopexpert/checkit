package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestApplication;
import de.oopexpert.checkit.support.TestDatabase;
import de.oopexpert.checkit.support.LogCapture;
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

            HttpResponse<String> rejected = send(app.httpPort(), "POST", "/api/auth/login", "{\"username\":\"\",\"password\":\"\"}",
                    csrfCookie(session), null);
            assertEquals(403, rejected.statusCode());
            assertEquals("about:blank", jsonField(rejected.body(), "type"));
            assertEquals("403", jsonField(rejected.body(), "status"));
            assertEquals("CSRF_INVALID", jsonField(rejected.body(), "code"));
            assertTrue(jsonField(rejected.body(), "requestId").matches("[0-9a-f]{8}"));

            HttpResponse<String> missingFields = send(app.httpPort(), "POST", "/api/auth/login", "{\"username\":\"\",\"password\":\"\"}",
                    csrfCookie(session), sessionToken(session.body()));
            assertEquals(422, missingFields.statusCode());
            assertEquals("VALIDATION_FAILED", jsonField(missingFields.body(), "code"));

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
                    .noneMatch(AuthApiIT::containsActiveSessionCookie));
        }
    }

    @Test void logoutRevokesSessionRotatesCsrfAndIsIdempotent() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (TestApplication app = TestApplication.started(TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()))) {
            HttpResponse<String> initialSession = send(app.httpPort(), "GET", "/api/auth/session", null, null, null);
            HttpResponse<String> login = send(app.httpPort(), "POST", "/api/auth/login",
                    "{\"username\":\"security_admin\",\"password\":\"" + PASSWORD + "\"}",
                    csrfCookie(initialSession), sessionToken(initialSession.body()));
            assertEquals(200, login.statusCode());
            String oldSessionCookie = cookie(login, "checkit_session");
            String csrfCookie = cookie(login, "checkit_csrf");
            String csrfToken = sessionToken(login.body());
            String cookies = oldSessionCookie + "; " + csrfCookie;

            HttpResponse<String> logout = send(app.httpPort(), "POST", AuthController.LOGOUT_PATH, "{}", cookies, csrfToken);
            assertEquals(200, logout.statusCode());
            assertTrue(logout.body().contains("\"csrfToken\":"));
            assertTrue(logout.headers().allValues("set-cookie").stream().anyMatch(value -> value.startsWith("checkit_session=;") && value.contains("Max-Age=0")),
                    logout.headers().allValues("set-cookie").toString());
            assertTrue(logout.headers().allValues("set-cookie").stream().anyMatch(value -> value.startsWith("checkit_csrf=")
                    && !value.startsWith("checkit_csrf=;") && !value.equals(csrfCookie)), logout.headers().allValues("set-cookie").toString());
            String rotatedCookie = lastCookie(logout, "checkit_csrf");
            String rotatedToken = sessionToken(logout.body());
            assertFalse(rotatedToken.equals(csrfToken));

            HttpResponse<String> afterLogout = send(app.httpPort(), "GET", "/api/auth/session", null,
                    oldSessionCookie + "; " + rotatedCookie, null);
            assertEquals(200, afterLogout.statusCode());
            assertTrue(afterLogout.body().contains("\"authenticated\":false"));
            HttpResponse<String> secondLogout = send(app.httpPort(), "POST", AuthController.LOGOUT_PATH, "{}",
                    rotatedCookie, rotatedToken);
            assertEquals(200, secondLogout.statusCode());
        }
    }

    @Test void logoutWithoutSessionCookieSucceedsAndCsrfFailuresPreserveSession() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (TestApplication app = TestApplication.started(TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()))) {
            HttpResponse<String> initialSession = send(app.httpPort(), "GET", "/api/auth/session", null, null, null);
            HttpResponse<String> noSessionLogout = send(app.httpPort(), "POST", AuthController.LOGOUT_PATH, "{}",
                    csrfCookie(initialSession), sessionToken(initialSession.body()));
            assertEquals(200, noSessionLogout.statusCode());

            HttpResponse<String> freshSession = send(app.httpPort(), "GET", "/api/auth/session", null, null, null);
            HttpResponse<String> login = send(app.httpPort(), "POST", "/api/auth/login",
                    "{\"username\":\"security_admin\",\"password\":\"" + PASSWORD + "\"}",
                    csrfCookie(freshSession), sessionToken(freshSession.body()));
            assertEquals(200, login.statusCode());
            String cookies = cookie(login, "checkit_session") + "; " + cookie(login, "checkit_csrf");
            String csrfToken = sessionToken(login.body());

            HttpResponse<String> missingCsrf = send(app.httpPort(), "POST", AuthController.LOGOUT_PATH, "{}", cookies, null);
            assertEquals(403, missingCsrf.statusCode());
            assertTrue(missingCsrf.body().contains("CSRF_INVALID"));
            HttpResponse<String> wrongCsrf = send(app.httpPort(), "POST", AuthController.LOGOUT_PATH, "{}", cookies, "wrong-token");
            assertEquals(403, wrongCsrf.statusCode());
            assertTrue(wrongCsrf.body().contains("CSRF_INVALID"));

            HttpResponse<String> stillAuthenticated = send(app.httpPort(), "GET", "/api/auth/session", null, cookies, null);
            assertTrue(stillAuthenticated.body().contains("\"authenticated\":true"));
            HttpResponse<String> readAgain = send(app.httpPort(), "GET", "/api/auth/session", null, cookies, null);
            assertEquals(sessionToken(stillAuthenticated.body()), sessionToken(readAgain.body()));
        }
    }

    @Test void initialPasswordChangeIsAllowedAndKeepsTheCurrentSession() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (LogCapture logs = new LogCapture();
                TestApplication app = TestApplication.started(TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()))) {
            HttpResponse<String> initialSession = send(app.httpPort(), "GET", "/api/auth/session", null, null, null);
            HttpResponse<String> login = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{\"username\":\"security_admin\",\"password\":\"" + PASSWORD + "\"}",
                    csrfCookie(initialSession), sessionToken(initialSession.body()));
            assertEquals(200, login.statusCode());
            assertTrue(login.body().contains("\"passwordChangeRequired\":true"));
            String cookies = cookie(login, "checkit_session") + "; " + cookie(login, "checkit_csrf");
            String csrfToken = sessionToken(login.body());

            HttpResponse<String> sessionDuringRequiredChange = send(app.httpPort(), "GET", AuthController.SESSION_PATH, null, cookies, null);
            assertEquals(200, sessionDuringRequiredChange.statusCode());
            assertTrue(sessionDuringRequiredChange.body().contains("\"passwordChangeRequired\":true"));
            HttpResponse<String> logout = send(app.httpPort(), "POST", AuthController.LOGOUT_PATH, "{}", cookies, csrfToken);
            assertEquals(200, logout.statusCode());

            HttpResponse<String> anonymousSession = send(app.httpPort(), "GET", AuthController.SESSION_PATH, null,
                    lastCookie(logout, "checkit_csrf"), null);
            HttpResponse<String> relogin = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{\"username\":\"security_admin\",\"password\":\"" + PASSWORD + "\"}",
                    lastCookie(logout, "checkit_csrf"), sessionToken(anonymousSession.body()));
            assertEquals(200, relogin.statusCode());
            assertTrue(relogin.body().contains("\"passwordChangeRequired\":true"));
            HttpResponse<String> protectedUsers = send(app.httpPort(), "GET", "/api/users", null,
                    cookie(relogin, "checkit_session") + "; " + cookie(relogin, "checkit_csrf"), null);
            assertEquals(403, protectedUsers.statusCode());
            assertTrue(protectedUsers.body().contains("PASSWORD_CHANGE_REQUIRED"));
            String activeCookies = cookie(relogin, "checkit_session") + "; " + cookie(relogin, "checkit_csrf");
            String activeCsrf = sessionToken(relogin.body());

            HttpResponse<String> wrongCurrentPassword = send(app.httpPort(), "POST", AuthController.PASSWORD_PATH,
                    "{\"currentPassword\":\"wrong-current-secret\",\"newPassword\":\"New-Initial-Password-2\"}",
                    activeCookies, activeCsrf);
            assertEquals(422, wrongCurrentPassword.statusCode());
            assertTrue(wrongCurrentPassword.body().contains("CURRENT_PASSWORD_WRONG"));
            assertFalse(wrongCurrentPassword.body().contains("wrong-current-secret"));

            HttpResponse<String> shortPassword = send(app.httpPort(), "POST", AuthController.PASSWORD_PATH,
                    "{\"currentPassword\":\"" + PASSWORD + "\",\"newPassword\":\"short\"}", activeCookies, activeCsrf);
            assertEquals(422, shortPassword.statusCode());
            assertTrue(shortPassword.body().contains("PASSWORD_TOO_SHORT"));

            String newPassword = "New-Initial-Password-2";
            HttpResponse<String> changed = send(app.httpPort(), "POST", AuthController.PASSWORD_PATH,
                    "{\"currentPassword\":\"" + PASSWORD + "\",\"newPassword\":\"" + newPassword + "\"}", activeCookies, activeCsrf);
            assertEquals(204, changed.statusCode());
            assertTrue(changed.headers().allValues("set-cookie").stream().noneMatch(value -> value.startsWith("checkit_session=")));

            HttpResponse<String> sessionAfterChange = send(app.httpPort(), "GET", AuthController.SESSION_PATH, null, activeCookies, null);
            assertTrue(sessionAfterChange.body().contains("\"authenticated\":true"));
            assertTrue(sessionAfterChange.body().contains("\"passwordChangeRequired\":false"));

            HttpResponse<String> logoutAfterChange = send(app.httpPort(), "POST", AuthController.LOGOUT_PATH, "{}", activeCookies, activeCsrf);
            assertEquals(200, logoutAfterChange.statusCode());
            HttpResponse<String> anonymousAfterChange = send(app.httpPort(), "GET", AuthController.SESSION_PATH, null, null, null);
            HttpResponse<String> oldPasswordLogin = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{\"username\":\"security_admin\",\"password\":\"" + PASSWORD + "\"}",
                    csrfCookie(anonymousAfterChange), sessionToken(anonymousAfterChange.body()));
            assertEquals(401, oldPasswordLogin.statusCode());
            assertTrue(oldPasswordLogin.body().contains("LOGIN_FAILED"));

            HttpResponse<String> newPasswordLogin = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{\"username\":\"security_admin\",\"password\":\"" + newPassword + "\"}",
                    csrfCookie(anonymousAfterChange), sessionToken(anonymousAfterChange.body()));
            assertEquals(200, newPasswordLogin.statusCode());
            assertTrue(newPasswordLogin.body().contains("\"passwordChangeRequired\":false"));
            assertFalse(newPasswordLogin.body().contains(PASSWORD));
            assertFalse(newPasswordLogin.body().contains(newPassword));
            assertFalse(logs.text().contains(PASSWORD));
            assertFalse(logs.text().contains(newPassword));
            assertFalse(logs.text().contains("wrong-current-secret"));
        }
    }

    @Test void expiredSessionReturnsCsrfTokenValidWithoutTheExpiredSessionCookie() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (TestApplication app = TestApplication.started(TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()))) {
            HttpResponse<String> initialSession = send(app.httpPort(), "GET", "/api/auth/session", null, null, null);
            HttpResponse<String> login = send(app.httpPort(), "POST", "/api/auth/login",
                    "{\"username\":\"security_admin\",\"password\":\"" + PASSWORD + "\"}",
                    csrfCookie(initialSession), sessionToken(initialSession.body()));
            assertEquals(200, login.statusCode());

            String cookies = cookie(login, "checkit_session") + "; " + cookie(login, "checkit_csrf");
            HttpResponse<String> expiredSession = send(app.httpPort(), "GET", "/api/auth/session", null,
                    cookies.replace(cookie(login, "checkit_session"), "checkit_session=invalid-session"), null);
            assertEquals(200, expiredSession.statusCode());
            assertTrue(expiredSession.body().contains("\"sessionExpired\":true"));
            assertTrue(expiredSession.headers().allValues("set-cookie").stream()
                    .anyMatch(value -> value.startsWith("checkit_session=;") && value.contains("Max-Age=0")));

            String csrfAfterExpiry = lastCookie(expiredSession, "checkit_csrf");
            HttpResponse<String> retryLogin = send(app.httpPort(), "POST", "/api/auth/login",
                    "{\"username\":\"security_admin\",\"password\":\"" + PASSWORD + "\"}",
                    csrfAfterExpiry, sessionToken(expiredSession.body()));
            assertEquals(200, retryLogin.statusCode(), retryLogin.body());
        }
    }

    @Test void tokenValueNeverAppearsInLogsOrResponses() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (LogCapture logs = new LogCapture();
                TestApplication app = TestApplication.started(TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()))) {
            HttpResponse<String> initialSession = send(app.httpPort(), "GET", AuthController.SESSION_PATH, null, null, null);
            assertEquals(200, initialSession.statusCode());
            assertTrue(initialSession.body().contains("\"csrfToken\":"));
            assertFalse(initialSession.body().contains("\"value\":"));
            HttpResponse<String> login = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{\"username\":\"security_admin\",\"password\":\"" + PASSWORD + "\"}",
                    csrfCookie(initialSession), sessionToken(initialSession.body()));
            assertEquals(200, login.statusCode());

            String sessionCookie = cookie(login, "checkit_session");
            String sessionValue = sessionCookie.substring(sessionCookie.indexOf('=') + 1);
            assertTrue(login.body().contains("\"csrfToken\":"));
            assertFalse(login.body().contains("\"value\":"));
            assertFalse(login.body().contains(sessionValue));
            assertFalse(logs.text().contains(sessionValue));

            HttpResponse<String> activeSession = send(app.httpPort(), "GET", AuthController.SESSION_PATH, null,
                    sessionCookie + "; " + cookie(login, "checkit_csrf"), null);
            assertEquals(200, activeSession.statusCode());
            assertTrue(activeSession.body().contains("\"authenticated\":true"));
            assertTrue(activeSession.body().contains("\"csrfToken\":"));
            assertFalse(activeSession.body().contains("\"value\":"));
            assertFalse(activeSession.body().contains(sessionValue));

            HttpResponse<String> logout = send(app.httpPort(), "POST", AuthController.LOGOUT_PATH, "{}",
                    sessionCookie + "; " + cookie(login, "checkit_csrf"), sessionToken(login.body()));
            assertEquals(200, logout.statusCode());
            assertFalse(logout.body().contains(sessionValue));
            assertFalse(logs.text().contains(sessionValue));

            HttpResponse<String> revokedSession = send(app.httpPort(), "GET", AuthController.SESSION_PATH, null, sessionCookie, null);
            assertEquals(200, revokedSession.statusCode());
            assertTrue(revokedSession.body().contains("\"sessionExpired\":true"));
            assertFalse(revokedSession.body().contains(sessionValue));
            assertFalse(logs.text().contains(sessionValue));

            String invalidValue = "distinctive-invalid-session-token";
            HttpResponse<String> bindingFailure = send(app.httpPort(), "GET", "/api/users", null,
                    SessionCookies.SESSION + "=" + invalidValue, null);
            assertEquals(401, bindingFailure.statusCode());
            assertTrue(bindingFailure.body().contains("SESSION_EXPIRED"));
            assertFalse(bindingFailure.body().contains(invalidValue));
            assertFalse(logs.text().contains(invalidValue));
            assertFalse(logs.text().isBlank(), "LogCapture muss tatsaechliche Logausgabe enthalten");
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

    private static String cookie(HttpResponse<String> response, String name) {
        return response.headers().allValues("set-cookie").stream().filter(value -> value.startsWith(name + "="))
                .filter(value -> !value.startsWith(name + "=;"))
                .map(value -> value.substring(0, value.indexOf(';'))).findFirst().orElseThrow();
    }

    private static String lastCookie(HttpResponse<String> response, String name) {
        return response.headers().allValues("set-cookie").stream().filter(value -> value.startsWith(name + "="))
                .filter(value -> !value.startsWith(name + "=;"))
                .reduce((first, second) -> second).map(value -> value.substring(0, value.indexOf(';'))).orElseThrow();
    }

    private static String sessionToken(String body) {
        return body.substring(body.indexOf("\"csrfToken\":\"") + 13, body.indexOf('"', body.indexOf("\"csrfToken\":\"") + 13));
    }

    private static boolean containsActiveSessionCookie(String header) {
        String cookieName = "checkit_session=";
        int valueStart = header.indexOf(cookieName);
        if (valueStart < 0) return false;
        valueStart += cookieName.length();
        int valueEnd = header.indexOf(';', valueStart);
        if (valueEnd <= valueStart) return false;
        return header.substring(valueStart, valueEnd).chars().noneMatch(Character::isWhitespace);
    }

    private static String jsonField(String json, String field) {
        String prefix = "\"" + field + "\":";
        int start = json.indexOf(prefix) + prefix.length();
        if (json.charAt(start) == '"') {
            int end = json.indexOf('"', start + 1);
            return json.substring(start + 1, end);
        }
        int end = json.indexOf(',', start);
        if (end < 0) end = json.indexOf('}', start);
        return json.substring(start, end);
    }
}
