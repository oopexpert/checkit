package de.oopexpert.checkit.support;

import de.oopexpert.checkit.adapters.inbound.http.AuthController;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

/** Wiederverwendbarer Cookie-/CSRF-Client fuer echte HTTP-Aufrufe gegen Test-Slices. */
public final class SliceHttpClient {
    private static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    private final int port;
    private final List<String> cookies = new ArrayList<>();
    private String csrfToken;

    public SliceHttpClient(int port) { this.port = port; }

    public HttpResponse<String> login(String username) {
        session();
        HttpResponse<String> login = send("POST", AuthController.LOGIN_PATH,
                "{\"username\":\"" + username + "\",\"password\":\"slice-password\"}", csrfToken);
        csrfToken = jsonValue(login.body(), "csrfToken");
        return login;
    }

    public HttpResponse<String> session() {
        HttpResponse<String> response = send("GET", AuthController.SESSION_PATH, null, null);
        csrfToken = jsonValue(response.body(), "csrfToken");
        return response;
    }

    public HttpResponse<String> get(String path) { return send("GET", path, null, null); }
    public HttpResponse<String> post(String path, String body) { return send("POST", path, body, csrfToken); }
    public HttpResponse<String> postWithoutCsrf(String path, String body) { return send("POST", path, body, null); }
    public HttpResponse<String> postWithCsrf(String path, String body, String token) { return send("POST", path, body, token); }
    public HttpResponse<String> put(String path, String body) { return send("PUT", path, body, csrfToken); }
    public HttpResponse<String> putWithoutCsrf(String path, String body) { return send("PUT", path, body, null); }
    public HttpResponse<String> putWithCsrf(String path, String body, String token) { return send("PUT", path, body, token); }
    public HttpResponse<String> delete(String path) { return send("DELETE", path, null, csrfToken); }
    public HttpResponse<String> deleteWithoutCsrf(String path) { return send("DELETE", path, null, null); }
    public HttpResponse<String> deleteWithCsrf(String path, String token) { return send("DELETE", path, null, token); }

    private HttpResponse<String> send(String method, String path, String body, String csrf) {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .timeout(Duration.ofSeconds(5));
        if (!cookies.isEmpty()) request.header("Cookie", String.join("; ", cookies));
        if (csrf != null) request.header("X-CSRF-Token", csrf);
        if (method.equals("POST") || method.equals("PUT") || method.equals("DELETE")) {
            request.header("Origin", "http://localhost:18081").header("Content-Type", "application/json")
                    .method(method, body == null ? HttpRequest.BodyPublishers.noBody()
                            : HttpRequest.BodyPublishers.ofString(body));
        } else request.GET();
        try {
            HttpResponse<String> response = CLIENT.send(request.build(), HttpResponse.BodyHandlers.ofString());
            response.headers().allValues("set-cookie").stream().map(SliceHttpClient::cookiePair).forEach(this::replaceCookie);
            return response;
        } catch (IOException error) {
            throw new IllegalStateException("Slice-HTTP-Aufruf fehlgeschlagen", error);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Slice-HTTP-Aufruf unterbrochen", error);
        }
    }

    private void replaceCookie(String cookie) {
        String name = cookie.substring(0, cookie.indexOf('='));
        cookies.removeIf(existing -> existing.startsWith(name + "="));
        if (!cookie.startsWith(name + "=;")) cookies.add(cookie);
    }

    private static String cookiePair(String header) { return header.substring(0, header.indexOf(';')); }

    private static String jsonValue(String json, String key) {
        String prefix = "\"" + key + "\":\"";
        int start = json.indexOf(prefix);
        if (start < 0) throw new IllegalStateException("HTTP-Antwort enthaelt kein Feld " + key);
        start += prefix.length();
        return json.substring(start, json.indexOf('"', start));
    }
}
