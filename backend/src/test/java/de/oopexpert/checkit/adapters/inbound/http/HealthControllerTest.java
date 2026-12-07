package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.FakeDatabaseProbe;
import de.oopexpert.checkit.support.Http;
import de.oopexpert.oopdi.OOPDI;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** HTTP-Vertrag von {@code GET /api/health} (AC1, AC2, AC5) ohne Datenbank: Profil {@code test} mit {@link FakeDatabaseProbe}. */
@Tag("server")
class HealthControllerTest {

    private static OOPDI<HttpServer> container;
    private static HttpServer server;
    private static FakeDatabaseProbe probe;

    @BeforeAll
    static void startServer() {
        System.setProperty("CHECKIT_HTTP_HOST", "127.0.0.1");
        System.setProperty("CHECKIT_HTTP_PORT", "0");
        container = new OOPDI<>(HttpServer.class, "test");
        container.startup();
        container.validate();
        server = container.getInstance(HttpServer.class);
        probe = container.getInstance(FakeDatabaseProbe.class);
        server.start();
    }

    @AfterAll
    static void stopServer() {
        try {
            server.stop();
            container.shutdown();
        } finally {
            System.clearProperty("CHECKIT_HTTP_HOST");
            System.clearProperty("CHECKIT_HTTP_PORT");
        }
    }

    @BeforeEach
    void resetProbe() {
        probe.setUp(true);
        probe.failWith(null);
    }

    /** Jetty schreibt das Leerzeichen vor {@code charset} nicht; semantisch identisch. */
    private static String contentType(HttpResponse<String> response) {
        return response.headers().firstValue("Content-Type").orElseThrow().replace(" ", "").toLowerCase();
    }

    @Test
    void returns200WithOkBodyAnonymously() {
        HttpResponse<String> response = Http.get(server.port(), "/api/health");

        assertEquals(200, response.statusCode());
        assertEquals("{\"status\":\"ok\",\"components\":{\"backend\":\"ok\",\"database\":\"ok\"}}", response.body());
        assertEquals("application/json;charset=utf-8", contentType(response));
        assertEquals("no-store", response.headers().firstValue("Cache-Control").orElseThrow());
        assertEquals("nosniff", response.headers().firstValue("X-Content-Type-Options").orElseThrow());
    }

    @Test
    void returns503WithUnreachableDatabaseAndSameBodyShape() {
        probe.setUp(false);

        HttpResponse<String> response = Http.get(server.port(), "/api/health");

        assertEquals(503, response.statusCode());
        assertEquals("{\"status\":\"error\",\"components\":{\"backend\":\"ok\",\"database\":\"unreachable\"}}",
                response.body());
        assertEquals("no-store", response.headers().firstValue("Cache-Control").orElseThrow());
    }

    @Test
    void reportsOkAgainAfterDatabaseReturns() {
        probe.setUp(false);
        assertEquals(503, Http.get(server.port(), "/api/health").statusCode());

        probe.setUp(true);

        assertEquals(200, Http.get(server.port(), "/api/health").statusCode());
    }

    @Test
    void unexpectedFailureYieldsGenericProblemWithoutDetails() {
        probe.failWith(new IllegalStateException("jdbc:postgresql://geheim passwort=abc"));

        HttpResponse<String> response = Http.get(server.port(), "/api/health");

        assertEquals(500, response.statusCode());
        assertEquals("application/problem+json;charset=utf-8", contentType(response));
        assertTrue(response.body().contains("\"code\":\"INTERNAL_ERROR\""));
        assertTrue(response.body().contains("\"requestId\""));
        assertFalse(response.body().contains("geheim"));
        assertFalse(response.body().contains("IllegalStateException"));
    }

    @Test
    void unknownAddressYieldsNotFoundProblemWithSecurityHeaders() {
        HttpResponse<String> response = Http.get(server.port(), "/api/gibt-es-nicht");

        assertEquals(404, response.statusCode());
        assertTrue(response.body().contains("\"code\":\"NOT_FOUND\""));
        assertEquals("no-store", response.headers().firstValue("Cache-Control").orElseThrow());
        assertEquals("nosniff", response.headers().firstValue("X-Content-Type-Options").orElseThrow());
    }
}
