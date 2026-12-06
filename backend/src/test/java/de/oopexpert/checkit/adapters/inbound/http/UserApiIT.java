package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.*;

import de.oopexpert.checkit.support.LogCapture;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestApplication;
import de.oopexpert.checkit.support.TestDatabase;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("integration")
class UserApiIT {
    private static final String ADMIN_INITIAL = "Dummy-Initial-Admin-Password-1";
    private static final String ADMIN_PASSWORD = "Changed-Admin-Password-2";
    private static final String INITIAL = "Initial-User-Password-3";
    private static final String CHANGED = "Changed-User-Password-4";
    private static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    @Test void administersUsersAndEnforcesManagerPermissionAndInitialChangeOverHttp() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (LogCapture logs = new LogCapture();
                TestApplication app = TestApplication.started(TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()))) {
            Session admin = login(app.httpPort(), "security_admin", ADMIN_INITIAL, null);
            HttpResponse<String> blocked = get(app.httpPort(), "/api/users", admin);
            assertEquals(403, blocked.statusCode());
            assertTrue(blocked.body().contains("PASSWORD_CHANGE_REQUIRED"));
            assertEquals(204, changePassword(app.httpPort(), admin, ADMIN_INITIAL, ADMIN_PASSWORD).statusCode());
            admin = login(app.httpPort(), "security_admin", ADMIN_PASSWORD, null);

            HttpResponse<String> anonymous = get(app.httpPort(), "/api/users", null);
            assertEquals(401, anonymous.statusCode());
            assertEquals(401, get(app.httpPort(), "/api/users/anna", null).statusCode());
            Session anonymousSession = anonymousSession(app.httpPort());
            assertEquals(401, post(app.httpPort(), "/api/users", anonymousSession,
                    "{\"username\":\"other\",\"initialPassword\":\"" + INITIAL + "\"}").statusCode());
            HttpResponse<String> created = post(app.httpPort(), "/api/users", admin,
                    "{\"username\":\"Anna\",\"initialPassword\":\"" + INITIAL + "\"}");
            assertEquals(201, created.statusCode(), created.body());
            assertEquals("/api/users/anna", created.headers().firstValue("Location").orElseThrow());
            assertTrue(created.body().contains("\"passwordChangeRequired\":true"));
            assertFalse(created.body().contains(INITIAL));
            HttpResponse<String> list = get(app.httpPort(), "/api/users", admin);
            assertEquals(200, list.statusCode());
            assertTrue(list.body().indexOf("anna") < list.body().indexOf("security_admin"));
            assertTrue(list.body().contains("\"self\":true"));
            HttpResponse<String> detail = get(app.httpPort(), "/api/users/anna", admin);
            assertTrue(detail.body().contains("\"self\":false"));
            HttpResponse<String> ownDetail = get(app.httpPort(), "/api/users/security_admin", admin);
            assertTrue(ownDetail.body().contains("\"self\":true"));
            HttpResponse<String> missing = get(app.httpPort(), "/api/users/no-such-user", admin);
            assertEquals(404, missing.statusCode());
            assertTrue(missing.body().contains("USER_NOT_FOUND"), missing.body());

            HttpResponse<String> duplicate = post(app.httpPort(), "/api/users", admin,
                    "{\"username\":\"ANNA\",\"initialPassword\":\"" + INITIAL + "\"}");
            assertEquals(409, duplicate.statusCode());
            assertTrue(duplicate.body().contains("USER_ALREADY_EXISTS"));
            assertTrue(duplicate.body().contains("USERNAME_TAKEN"));
            assertEquals(422, post(app.httpPort(), "/api/users", admin, "{\"username\":\"\",\"initialPassword\":\"short\"}").statusCode());
            assertEquals(422, post(app.httpPort(), "/api/users", admin,
                    "{\"username\":\"ab\",\"initialPassword\":\"12345678\"}").statusCode());
            assertEquals(422, post(app.httpPort(), "/api/users", admin,
                    "{\"username\":\"" + "a".repeat(31) + "\",\"initialPassword\":\"12345678\"}").statusCode());
            assertEquals(422, post(app.httpPort(), "/api/users", admin,
                    "{\"username\":\"bad!name\",\"initialPassword\":\"12345678\"}").statusCode());
            assertEquals(422, post(app.httpPort(), "/api/users", admin,
                    "{\"username\":\"new\",\"initialPassword\":\"12345678\"}").statusCode());
            assertEquals(422, post(app.httpPort(), "/api/users", admin,
                    "{\"username\":\"longuser\",\"initialPassword\":\"" + "x".repeat(129) + "\"}").statusCode());
            assertFalse(logs.text().contains(INITIAL));
            assertFalse(list.body().contains(INITIAL));

            Session basic = login(app.httpPort(), "anna", INITIAL, null);
            HttpResponse<String> firstLoginRestriction = get(app.httpPort(), "/api/users", basic);
            assertEquals(403, firstLoginRestriction.statusCode());
            assertTrue(firstLoginRestriction.body().contains("PASSWORD_CHANGE_REQUIRED"));
            assertEquals(204, changePassword(app.httpPort(), basic, INITIAL, CHANGED).statusCode());
            basic = login(app.httpPort(), "anna", CHANGED, null);
            HttpResponse<String> reset = post(app.httpPort(), "/api/users/anna/password-reset", admin,
                    "{\"newInitialPassword\":\"Reset-User-Password-5\"}");
            assertEquals(204, reset.statusCode(), reset.body());
            assertFalse(reset.body().contains("Reset-User-Password-5"));
            assertEquals(401, get(app.httpPort(), "/api/users", basic).statusCode());
            assertEquals(401, loginStatus(app.httpPort(), "anna", CHANGED));
            Session resetLogin = login(app.httpPort(), "anna", "Reset-User-Password-5", null);
            HttpResponse<String> requiredChange = get(app.httpPort(), "/api/users", resetLogin);
            assertEquals(403, requiredChange.statusCode());
            assertTrue(requiredChange.body().contains("PASSWORD_CHANGE_REQUIRED"));
            assertEquals(204, changePassword(app.httpPort(), resetLogin, "Reset-User-Password-5", CHANGED).statusCode());
            basic = login(app.httpPort(), "anna", CHANGED, null);
            HttpResponse<String> invalidReset = post(app.httpPort(), "/api/users/anna/password-reset", admin,
                    "{\"newInitialPassword\":\"short\"}");
            assertEquals(422, invalidReset.statusCode());
            assertTrue(invalidReset.body().contains("newInitialPassword"));
            HttpResponse<String> ownReset = post(app.httpPort(), "/api/users/security_admin/password-reset", admin,
                    "{\"newInitialPassword\":\"Never-Logged-Password-7\"}");
            assertEquals(409, ownReset.statusCode());
            assertTrue(ownReset.body().contains("OWN_ACCOUNT_PROTECTED"));
            HttpResponse<String> missingReset = post(app.httpPort(), "/api/users/missing/password-reset", admin,
                    "{\"newInitialPassword\":\"Valid-Initial-Password-8\"}");
            assertEquals(404, missingReset.statusCode());
            assertEquals(403, post(app.httpPort(), "/api/users/anna/password-reset", basic,
                    "{\"newInitialPassword\":\"Valid-Initial-Password-8\"}").statusCode());
            Session anonymousReset = anonymousSession(app.httpPort());
            assertEquals(401, post(app.httpPort(), "/api/users/anna/password-reset", anonymousReset,
                    "{\"newInitialPassword\":\"Valid-Initial-Password-8\"}").statusCode());
            assertFalse(logs.text().contains("Reset-User-Password-5"));
            assertFalse(logs.text().contains("Never-Logged-Password-7"));
            assertEquals(403, get(app.httpPort(), "/api/users", basic).statusCode());
            assertEquals(403, get(app.httpPort(), "/api/users/security_admin", basic).statusCode());
            assertEquals(403, post(app.httpPort(), "/api/users", basic,
                    "{\"username\":\"other\",\"initialPassword\":\"" + INITIAL + "\"}").statusCode());

            assertEquals(409, delete(app.httpPort(), "/api/users/security_admin", admin).statusCode());
            assertEquals(403, delete(app.httpPort(), "/api/users/anna", basic).statusCode());
            assertEquals(401, delete(app.httpPort(), "/api/users/anna", anonymousSession(app.httpPort())).statusCode());
            assertEquals(403, delete(app.httpPort(), "/api/users/anna", new Session(admin.csrfCookie(), "invalid", admin.sessionCookie())).statusCode());
            HttpResponse<String> deleted = delete(app.httpPort(), "/api/users/anna", admin);
            assertEquals(204, deleted.statusCode(), deleted.body());
            HttpResponse<String> deletedList = get(app.httpPort(), "/api/users", admin);
            assertEquals(200, deletedList.statusCode());
            assertFalse(deletedList.body().contains("\"username\":\"anna\""));
            assertEquals(401, get(app.httpPort(), "/api/users", basic).statusCode());
            assertEquals(401, loginStatus(app.httpPort(), "anna", CHANGED));
            assertEquals(404, delete(app.httpPort(), "/api/users/anna", admin).statusCode());
            assertEquals(201, post(app.httpPort(), "/api/users", admin,
                    "{\"username\":\"anna\",\"initialPassword\":\"" + INITIAL + "\"}").statusCode());
            HttpResponse<String> refreshedList = get(app.httpPort(), "/api/users", admin);
            assertEquals(200, refreshedList.statusCode());
            assertTrue(refreshedList.body().contains("\"username\":\"anna\""));
            assertFalse(logs.text().contains(INITIAL));
        }
    }

    private static HttpResponse<String> changePassword(int port, Session session, String oldPassword, String newPassword) throws Exception {
        return send(port, "POST", AuthController.PASSWORD_PATH,
                "{\"currentPassword\":\"" + oldPassword + "\",\"newPassword\":\"" + newPassword + "\"}", session);
    }

    private static int loginStatus(int port, String username, String password) throws Exception {
        HttpResponse<String> csrfSession = send(port, "GET", AuthController.SESSION_PATH, null, null);
        String csrfCookie = cookie(csrfSession, "checkit_csrf");
        String csrfToken = csrfSession.body().split("\"csrfToken\":\"")[1].split("\"")[0];
        return send(port, "POST", AuthController.LOGIN_PATH,
                "{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}",
                new Session(csrfCookie, csrfToken, null)).statusCode();
    }

    private static Session login(int port, String username, String password, String oldCsrfCookie) throws Exception {
        HttpResponse<String> csrfSession = send(port, "GET", AuthController.SESSION_PATH, null, null);
        String csrfCookie = oldCsrfCookie == null ? cookie(csrfSession, "checkit_csrf") : oldCsrfCookie;
        String csrfToken = csrfSession.body().split("\"csrfToken\":\"")[1].split("\"")[0];
        HttpResponse<String> response = send(port, "POST", AuthController.LOGIN_PATH,
                "{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}", new Session(csrfCookie, csrfToken, null));
        assertEquals(200, response.statusCode(), response.body());
        return new Session(cookie(response, "checkit_csrf"), response.body().split("\"csrfToken\":\"")[1].split("\"")[0],
                cookie(response, "checkit_session"));
    }

    private static Session anonymousSession(int port) throws Exception {
        HttpResponse<String> response = send(port, "GET", AuthController.SESSION_PATH, null, null);
        return new Session(cookie(response, "checkit_csrf"), response.body().split("\"csrfToken\":\"")[1].split("\"")[0], null);
    }

    private static HttpResponse<String> get(int port, String path, Session session) throws Exception {
        return send(port, "GET", path, null, session);
    }

    private static HttpResponse<String> post(int port, String path, Session session, String body) throws Exception {
        return send(port, "POST", path, body, session);
    }

    private static HttpResponse<String> delete(int port, String path, Session session) throws Exception {
        return send(port, "DELETE", path, null, session);
    }

    private static HttpResponse<String> send(int port, String method, String path, String body, Session session) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).timeout(Duration.ofSeconds(20));
        if (session != null) {
            request.header("Cookie", session.csrfCookie() + (session.sessionCookie() == null ? "" : "; " + session.sessionCookie()));
            if (session.token() != null) request.header("X-CSRF-Token", session.token());
        }
        if (method.equals("POST")) request.header("Origin", "http://localhost:18081").header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body));
        else if (method.equals("DELETE")) request.header("Origin", "http://localhost:18081").DELETE();
        else request.GET();
        return CLIENT.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static String cookie(HttpResponse<String> response, String name) {
        return response.headers().allValues("set-cookie").stream().filter(value -> value.startsWith(name + "=") && !value.startsWith(name + "=;"))
                .map(value -> value.substring(0, value.indexOf(';'))).reduce((first, second) -> second).orElseThrow();
    }

    private record Session(String csrfCookie, String token, String sessionCookie) { }
}
