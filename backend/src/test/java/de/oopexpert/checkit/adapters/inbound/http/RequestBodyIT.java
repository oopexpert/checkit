package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.LogCapture;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestApplication;
import de.oopexpert.checkit.support.TestDatabase;
import java.net.URI;
import java.io.ByteArrayInputStream;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("integration")
class RequestBodyIT {
    private static final String INITIAL_ADMIN_PASSWORD = "Dummy-Initial-Admin-Password-1";
    private static final String ADMIN_PASSWORD = "Changed-Admin-Password-2";
    private static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    @Test
    void mapsWrongContentTypeMalformedJsonAndOversizedJsonToStableProblemResponses() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (TestApplication app = TestApplication.started(
                TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()));
                LogCapture logs = new LogCapture()) {
            HttpResponse<String> session = send(app.httpPort(), "GET", AuthController.SESSION_PATH, null, null, null, null);
            String anonymousCookie = cookie(session);
            String anonymousToken = jsonField(session.body(), "csrfToken");
            HttpResponse<String> login = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{\"username\":\"security_admin\",\"password\":\"" + INITIAL_ADMIN_PASSWORD + "\"}",
                    "application/json", anonymousCookie, anonymousToken);
            String cookie = cookie(login);
            String token = jsonField(login.body(), "csrfToken");
            HttpResponse<String> changePassword = send(app.httpPort(), "POST", AuthController.PASSWORD_PATH,
                    "{\"currentPassword\":\"" + INITIAL_ADMIN_PASSWORD + "\",\"newPassword\":\"" + ADMIN_PASSWORD + "\"}",
                    "application/json", cookie, token);
            assertEquals(204, changePassword.statusCode());

            HttpResponse<String> wrongContentType = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{}", "text/plain", cookie, token);
            HttpResponse<String> missingContentType = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{}", null, cookie, token);
            HttpResponse<String> unsupportedCharset = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{}", "application/json; charset=ISO-8859-1", cookie, token);
            HttpResponse<String> duplicateCharset = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{}", "application/json; charset=UTF-8; charset=UTF-8", cookie, token);
            HttpResponse<String> malformedJson = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "not-secret-token {", "application/json", cookie, token);
            HttpResponse<String> unknownField = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{\"unexpected\":\"secret\"}", "application/json", cookie, token);
            HttpResponse<String> trailingJson = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{}{}", "application/json", cookie, token);
            HttpResponse<String> emptyJson = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "", "application/json", cookie, token);
            HttpResponse<String> nullJson = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "null", "application/json", cookie, token);
            HttpResponse<String> oversized = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    " ".repeat((int) HttpServer.MAX_REQUEST_SIZE_BYTES + 1), "application/json", cookie, token);
            HttpResponse<String> beyondTransportLimit = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    " ".repeat((int) HttpServer.MAX_REQUEST_SIZE_BYTES * 3), "application/json", cookie, token);
            String createBody = "{\"username\":\"chunked-body-test\",\"initialPassword\":\"Valid-Body-Password-8\"}";
            HttpResponse<String> chunkedOversized = sendChunked(app.httpPort(), UserController.PATH,
                    createBody + " ".repeat((int) HttpServer.MAX_REQUEST_SIZE_BYTES + 1), cookie, token);
            HttpResponse<String> createWrongType = send(app.httpPort(), "POST", UserController.PATH,
                    "{\"username\":\"body-test\",\"initialPassword\":\"Valid-Body-Password-9\"}", "text/plain", cookie, token);
            HttpResponse<String> resetWrongType = send(app.httpPort(), "POST", UserController.PATH + "/missing/password-reset",
                    "{}", "text/plain", cookie, token);
            HttpResponse<String> passwordWrongType = send(app.httpPort(), "POST", AuthController.PASSWORD_PATH,
                    "{}", "text/plain", cookie, token);

            assertProblem(wrongContentType, 415, "UNSUPPORTED_MEDIA_TYPE");
            assertProblem(createWrongType, 415, "UNSUPPORTED_MEDIA_TYPE");
            assertProblem(resetWrongType, 415, "UNSUPPORTED_MEDIA_TYPE");
            assertProblem(passwordWrongType, 415, "UNSUPPORTED_MEDIA_TYPE");
            assertProblem(missingContentType, 415, "UNSUPPORTED_MEDIA_TYPE");
            assertProblem(unsupportedCharset, 415, "UNSUPPORTED_MEDIA_TYPE");
            assertProblem(duplicateCharset, 415, "UNSUPPORTED_MEDIA_TYPE");
            assertProblem(send(app.httpPort(), "POST", AuthController.LOGIN_PATH, "{}",
                    "application/json; unknown=value", cookie, token), 415, "UNSUPPORTED_MEDIA_TYPE");
            assertProblem(send(app.httpPort(), "POST", AuthController.LOGIN_PATH, "{}",
                    "application/json; charset=", cookie, token), 415, "UNSUPPORTED_MEDIA_TYPE");
            assertProblem(malformedJson, 422, "VALIDATION_FAILED");
            assertProblem(unknownField, 422, "VALIDATION_FAILED");
            assertProblem(trailingJson, 422, "VALIDATION_FAILED");
            assertProblem(emptyJson, 422, "VALIDATION_FAILED");
            assertProblem(nullJson, 422, "VALIDATION_FAILED");
            assertStatusCode(oversized, 413, "PAYLOAD_TOO_LARGE");
            assertStatusCode(beyondTransportLimit, 413, "PAYLOAD_TOO_LARGE");
            assertStatusCode(chunkedOversized, 413, "PAYLOAD_TOO_LARGE");
            assertFalse(malformedJson.body().contains("JsonEOFException"));
            assertFalse(malformedJson.body().contains("not-secret-token"));
            assertFalse(unknownField.body().contains("secret"));
            assertFalse(logs.text().contains("not-secret-token"));
            assertFalse(logs.text().contains("Valid-Body-Password-9"));
            assertFalse(logs.text().contains("JsonEOFException"));

            String lossyDecodedPassword = "New-Password-Start-\uFFFD(Tail-9";
            byte[] invalidUtf8Password = ("{\"currentPassword\":\"" + ADMIN_PASSWORD
                    + "\",\"newPassword\":\"New-Password-Start-")
                    .getBytes(StandardCharsets.UTF_8);
            byte[] invalidUtf8Suffix = "(Tail-9\"}".getBytes(StandardCharsets.UTF_8);
            byte[] invalidUtf8Body = new byte[invalidUtf8Password.length + 2 + invalidUtf8Suffix.length];
            System.arraycopy(invalidUtf8Password, 0, invalidUtf8Body, 0, invalidUtf8Password.length);
            invalidUtf8Body[invalidUtf8Password.length] = (byte) 0xC3;
            invalidUtf8Body[invalidUtf8Password.length + 1] = 0x28;
            System.arraycopy(invalidUtf8Suffix, 0, invalidUtf8Body, invalidUtf8Password.length + 2, invalidUtf8Suffix.length);
            HttpResponse<String> invalidUtf8 = sendBytes(app.httpPort(), AuthController.PASSWORD_PATH,
                    invalidUtf8Body, "application/json; charset=UTF-8", cookie, token);
            assertProblem(invalidUtf8, 422, "VALIDATION_FAILED");
            assertFalse(invalidUtf8.body().contains("fieldErrors"));

            HttpResponse<String> unchangedPasswordLogin = send(app.httpPort(), "GET", AuthController.SESSION_PATH, null, null, null, null);
            HttpResponse<String> stillOriginalPassword = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{\"username\":\"security_admin\",\"password\":\"" + ADMIN_PASSWORD + "\"}",
                    "application/json", cookie(unchangedPasswordLogin), jsonField(unchangedPasswordLogin.body(), "csrfToken"));
            assertEquals(200, stillOriginalPassword.statusCode());
            HttpResponse<String> freshSession = send(app.httpPort(), "GET", AuthController.SESSION_PATH, null, null, null, null);
            HttpResponse<String> lossyPasswordRejected = send(app.httpPort(), "POST", AuthController.LOGIN_PATH,
                    "{\"username\":\"security_admin\",\"password\":\"" + lossyDecodedPassword + "\"}",
                    "application/json", cookie(freshSession), jsonField(freshSession.body(), "csrfToken"));
            assertEquals(401, lossyPasswordRejected.statusCode());

            HttpResponse<String> validCreateAfterRejectedBody = send(app.httpPort(), "POST", UserController.PATH,
                    "{\"username\":\"body-test\",\"initialPassword\":\"Valid-Body-Password-9\"}",
                    "application/json", cookie, token);
            assertEquals(201, validCreateAfterRejectedBody.statusCode());
            HttpResponse<String> validCreateAfterChunkedRejection = send(app.httpPort(), "POST", UserController.PATH,
                    createBody, "application/json", cookie, token);
            assertEquals(201, validCreateAfterChunkedRejection.statusCode());
        }
    }

    @Test
    void authenticationAndAuthorizationPrecedeBodyValidation() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (TestApplication app = TestApplication.started(
                TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()))) {
            Session anonymous = anonymousSession(app.httpPort());
            assertBodyRejections(app.httpPort(), anonymous, 401);

            Session administrator = login(app.httpPort(), "security_admin", INITIAL_ADMIN_PASSWORD);
            assertEquals(204, send(app.httpPort(), "POST", AuthController.PASSWORD_PATH,
                    "{\"currentPassword\":\"" + INITIAL_ADMIN_PASSWORD + "\",\"newPassword\":\"" + ADMIN_PASSWORD + "\"}",
                    "application/json", administrator.cookies(), administrator.token()).statusCode());
            administrator = login(app.httpPort(), "security_admin", ADMIN_PASSWORD);
            assertEquals(201, send(app.httpPort(), "POST", UserController.PATH,
                    "{\"username\":\"body-basic\",\"initialPassword\":\"Basic-User-Password-9\"}",
                    "application/json", administrator.cookies(), administrator.token()).statusCode());
            Session initialUser = login(app.httpPort(), "body-basic", "Basic-User-Password-9");
            assertBodyRejections(app.httpPort(), initialUser, 403,
                    UserController.PATH, UserController.PATH + "/missing/password-reset");
            assertEquals(422, send(app.httpPort(), "POST", AuthController.PASSWORD_PATH, "{}", "application/json",
                    initialUser.cookies(), initialUser.token()).statusCode());
            assertEquals(204, send(app.httpPort(), "POST", AuthController.PASSWORD_PATH,
                    "{\"currentPassword\":\"Basic-User-Password-9\",\"newPassword\":\"Basic-User-Changed-9\"}",
                    "application/json", initialUser.cookies(), initialUser.token()).statusCode());
            Session noPermission = login(app.httpPort(), "body-basic", "Basic-User-Changed-9");
            assertBodyRejections(app.httpPort(), noPermission, 403,
                    UserController.PATH, UserController.PATH + "/missing/password-reset");
            assertEquals(422, send(app.httpPort(), "POST", AuthController.PASSWORD_PATH, "{}", "application/json",
                    noPermission.cookies(), noPermission.token()).statusCode());
        }
    }

    private static void assertBodyRejections(int port, Session session, int expectedStatus) throws Exception {
        assertBodyRejections(port, session, expectedStatus,
                UserController.PATH, UserController.PATH + "/missing/password-reset", AuthController.PASSWORD_PATH);
    }

    private static void assertBodyRejections(int port, Session session, int expectedStatus, String... paths) throws Exception {
        for (String path : paths) {
            HttpResponse<String> wrongType = send(port, "POST", path, "{}", "text/plain", session.cookies(), session.token());
            assertEquals(expectedStatus, wrongType.statusCode(), path + " wrong type: " + wrongType.body());
            HttpResponse<String> malformed = send(port, "POST", path, "{", "application/json", session.cookies(), session.token());
            assertEquals(expectedStatus, malformed.statusCode(), path + " malformed: " + malformed.body());
            HttpResponse<String> oversized = send(port, "POST", path, "x".repeat((int) HttpServer.MAX_REQUEST_SIZE_BYTES + 1),
                    "application/json", session.cookies(), session.token());
            assertEquals(expectedStatus, oversized.statusCode(), path + " oversized: " + oversized.body());
        }
    }

    private static Session anonymousSession(int port) throws Exception {
        HttpResponse<String> response = send(port, "GET", AuthController.SESSION_PATH, null, null, null, null);
        return new Session(cookie(response), jsonField(response.body(), "csrfToken"));
    }

    private static Session login(int port, String username, String password) throws Exception {
        Session anonymous = anonymousSession(port);
        HttpResponse<String> response = send(port, "POST", AuthController.LOGIN_PATH,
                "{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}",
                "application/json", anonymous.cookies(), anonymous.token());
        assertEquals(200, response.statusCode(), response.body());
        return new Session(cookie(response), jsonField(response.body(), "csrfToken"));
    }

    private static String cookie(HttpResponse<String> response) {
        return response.headers().allValues("set-cookie").stream()
                .map(value -> value.substring(0, value.indexOf(';')))
                .reduce((first, second) -> first + "; " + second)
                .orElseThrow();
    }

    private static void assertProblem(HttpResponse<String> response, int status, String code) {
        assertEquals(status, response.statusCode(), response.body());
        assertEquals("about:blank", jsonField(response.body(), "type"));
        assertEquals(Integer.toString(status), jsonField(response.body(), "status"));
        assertEquals(code, jsonField(response.body(), "code"));
        assertEquals(8, jsonField(response.body(), "requestId").length());
        assertFalse(response.body().contains("message"));
    }

    private static void assertStatusCode(HttpResponse<String> response, int status, String code) {
        assertEquals(status, response.statusCode());
        assertTrue(response.body().contains("\"code\":\"" + code + "\""), response.body());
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

    private static HttpResponse<String> send(int port, String method, String path, String body,
            String contentType, String cookie, String token) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .timeout(Duration.ofSeconds(20));
        if (cookie != null) request.header("Cookie", cookie);
        if (token != null) request.header("X-CSRF-Token", token);
        if (method.equals("POST")) {
            request.header("Origin", "http://localhost:18081");
            if (contentType != null) request.header("Content-Type", contentType);
            request.POST(HttpRequest.BodyPublishers.ofString(body));
        } else {
            request.GET();
        }
        return CLIENT.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static HttpResponse<String> sendBytes(int port, String path, byte[] body,
            String contentType, String cookie, String token) throws Exception {
        HttpRequest request = request(port, path, cookie, token)
                .header("Content-Type", contentType)
                .POST(HttpRequest.BodyPublishers.ofByteArray(body)).build();
        return CLIENT.send(request, HttpResponse.BodyHandlers.ofString());
    }

    private static HttpResponse<String> sendChunked(int port, String path, String body,
            String cookie, String token) throws Exception {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        HttpRequest request = request(port, path, cookie, token)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofInputStream(() -> new ByteArrayInputStream(bytes))).build();
        return CLIENT.send(request, HttpResponse.BodyHandlers.ofString());
    }

    private static HttpRequest.Builder request(int port, String path, String cookie, String token) {
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .timeout(Duration.ofSeconds(20))
                .header("Origin", "http://localhost:18081")
                .header("Cookie", cookie)
                .header("X-CSRF-Token", token);
    }

    private record Session(String cookies, String token) { }
}
