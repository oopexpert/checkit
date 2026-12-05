package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestApplication;
import de.oopexpert.checkit.support.TestDatabase;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("integration")
class SecurityContextIsolationIT {
    private static final String PASSWORD = "Dummy-Initial-Admin-Password-1";
    private static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    @Test void fourHundredConcurrentAuthenticatedAndAnonymousRequestsNeverShareIdentity() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (TestApplication app = TestApplication.started(TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()));
                var executor = Executors.newFixedThreadPool(24)) {
            String sessionCookie = loginCookie(app.httpPort());
            List<java.util.concurrent.Future<Boolean>> results = new ArrayList<>();
            for (int index = 0; index < 400; index++) {
                boolean authenticated = index % 2 == 0;
                int requestKind = index % 11;
                final int currentIndex = index;
                results.add(executor.submit(() -> request(app.httpPort(), sessionCookie, authenticated, requestKind)));
            }
            for (int index = 0; index < results.size(); index++) {
                assertTrue(results.get(index).get(), "parallel request mismatch at index " + index);
            }
        }
    }

    private static String loginCookie(int port) throws Exception {
        HttpResponse<String> session = send(port, "/api/auth/session", null, null, null);
        String csrfCookie = session.headers().allValues("set-cookie").stream().filter(value -> value.startsWith("checkit_csrf="))
                .map(value -> value.substring(0, value.indexOf(';'))).findFirst().orElseThrow();
        String csrfToken = jsonValue(session.body(), "csrfToken");
        HttpResponse<String> login = send(port, "/api/auth/login", csrfCookie, csrfToken,
                "{\"username\":\"security_admin\",\"password\":\"" + PASSWORD + "\"}");
        assertEquals(200, login.statusCode());
        return login.headers().allValues("set-cookie").stream().filter(value -> value.startsWith("checkit_session="))
                .map(value -> value.substring(0, value.indexOf(';'))).findFirst().orElseThrow();
    }

    private static boolean requestSession(int port, String cookie, boolean authenticated) throws Exception {
        HttpResponse<String> response = send(port, "/api/auth/session", cookie, null, null);
        if (response.statusCode() != 200) return false;
        return response.body().contains("\"authenticated\":" + authenticated);
    }

    private static boolean request(int port, String sessionCookie, boolean authenticated, int kind) throws Exception {
        return requestSession(port, authenticated ? sessionCookie : null, authenticated);
    }

    private static HttpResponse<String> send(int port, String path, String cookie, String token, String body) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).timeout(Duration.ofSeconds(20));
        if (cookie != null) request.header("Cookie", cookie);
        if (token != null) request.header("X-CSRF-Token", token);
        if (body == null) request.GET();
        else request.header("Origin", "http://localhost:18081").header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body));
        return CLIENT.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static String jsonValue(String json, String key) {
        String marker = "\"" + key + "\":\"";
        int start = json.indexOf(marker) + marker.length();
        return json.substring(start, json.indexOf('"', start));
    }
}
