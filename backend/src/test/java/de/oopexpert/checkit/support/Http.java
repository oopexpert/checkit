package de.oopexpert.checkit.support;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/** Schlanker HTTP-Client fuer Tests gegen {@code 127.0.0.1:<port>}; sendet nie Anmeldenachweise. */
public final class Http {

    private Http() {
    }

    public static HttpResponse<String> send(HttpRequest request) throws IOException, InterruptedException {
        return send(request, Duration.ofSeconds(5));
    }

    public static HttpResponse<String> send(HttpRequest request, Duration connectTimeout)
            throws IOException, InterruptedException {
        try (HttpClient client = HttpClient.newBuilder().connectTimeout(connectTimeout).build()) {
            return client.send(request, HttpResponse.BodyHandlers.ofString());
        }
    }

    public static HttpResponse<String> get(int port, String path) {
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .timeout(Duration.ofSeconds(10))
                .GET()
                .build();
        try {
            return send(request);
        } catch (IOException e) {
            throw new IllegalStateException("HTTP-Aufruf fehlgeschlagen: " + e.getClass().getSimpleName(), e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("HTTP-Aufruf unterbrochen", e);
        }
    }
}
