package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.Http;
import de.oopexpert.checkit.support.TestApplication;
import java.net.URL;
import java.net.URLClassLoader;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** T2: echte Javalin-HTTP-Auslieferung mit isolierten Klassenpfadressourcen statt Docker. */
@Tag("server")
class StaticFrontendHttpSliceTest {

    private static TestApplication application;
    private static URLClassLoader frontendClassLoader;
    private static int port;

    @BeforeAll
    static void startServer() throws Exception {
        URL frontendResources = Path.of("target", "test-classes", "isolated-frontend").toUri().toURL();
        frontendClassLoader = new URLClassLoader(new URL[] {frontendResources},
                StaticFrontendHttpSliceTest.class.getClassLoader());
        application = TestApplication.startedWithClassLoader(settings(), "test", frontendClassLoader);
        port = application.httpPort();
    }

    @AfterAll
    static void stopServer() throws Exception {
        if (application != null) application.close();
        if (frontendClassLoader != null) frontendClassLoader.close();
    }

    @Test
    void servesIndexAndSpaFallbackWithSecurityAndNoCacheHeaders() {
        HttpResponse<String> root = Http.get(port, "/");
        HttpResponse<String> spaRoute = Http.get(port, "/my-clients/Demo");

        assertEquals(200, root.statusCode());
        assertTrue(root.body().contains("test-frontend"));
        assertEquals(200, spaRoute.statusCode());
        assertTrue(spaRoute.body().contains("test-frontend"));
        assertEquals("no-cache", root.headers().firstValue("Cache-Control").orElseThrow());
        assertEquals("no-cache", spaRoute.headers().firstValue("Cache-Control").orElseThrow());
        assertStaticSecurityHeaders(root);
        assertStaticSecurityHeaders(spaRoute);
    }

    @Test
    void servesHashedAssetsWithLongImmutableCacheAndSecurityHeaders() {
        HttpResponse<String> response = Http.get(port, "/assets/app.123abc.js");

        assertEquals(200, response.statusCode());
        assertTrue(response.body().contains("test-asset"));
        assertEquals("public, max-age=31536000, immutable",
                response.headers().firstValue("Cache-Control").orElseThrow());
        assertStaticSecurityHeaders(response);
    }

    @Test
    void missingAssetsNeverReceiveTheSpaDocument() {
        HttpResponse<String> missingAsset = Http.get(port, "/assets/missing.js");

        assertEquals(404, missingAsset.statusCode());
        assertFalse(missingAsset.body().contains("test-frontend"),
                "fehlende Asset-Dateien duerfen keinen SPA-Rueckfall erhalten");
        assertStaticSecurityHeaders(missingAsset);
    }

    @Test
    void unknownApiRoutesNeverReceiveTheSpaDocument() {
        HttpResponse<String> unknownApi = Http.get(port, "/api/unbekannt");

        assertFalse(unknownApi.body().contains("test-frontend"),
                "unbekannte API-Anfragen duerfen niemals index.html erhalten");
        assertEquals(404, unknownApi.statusCode());
        assertTrue(unknownApi.body().contains("\"code\":\"NOT_FOUND\""));
        assertStaticSecurityHeaders(unknownApi);
    }

    @Test
    void healthApiResponseRemainsJsonWithSecurityHeaders() {
        HttpResponse<String> response = Http.get(port, "/api/health");

        assertEquals(200, response.statusCode());
        assertTrue(response.body().contains("\"status\":\"ok\""));
        assertEquals("no-store", response.headers().firstValue("Cache-Control").orElseThrow());
        assertStaticSecurityHeaders(response);
    }

    @Test
    void startsWithoutFrontendAndKeepsRootNotFound() throws Exception {
        try (URLClassLoader emptyClassLoader = new URLClassLoader(new URL[0],
                StaticFrontendHttpSliceTest.class.getClassLoader());
                TestApplication noFrontend = TestApplication.startedWithClassLoader(settings(), "test", emptyClassLoader)) {
            HttpResponse<String> response = Http.get(noFrontend.httpPort(), "/");

            assertEquals(404, response.statusCode());
            assertTrue(response.body().contains("\"code\":\"NOT_FOUND\""));
            assertFalse(response.body().contains("test-frontend"));
        }
    }

    private static Map<String, String> settings() {
        Map<String, String> settings = new LinkedHashMap<>();
        settings.put("CHECKIT_DB_URL", "jdbc:postgresql://127.0.0.1:1/checkit_slice_unused");
        settings.put("CHECKIT_DB_USER", "slice-unused");
        settings.put("CHECKIT_DB_PASSWORD", "slice-unused");
        settings.put("SECURITY_ADMIN_PASSWORD", "Dummy-Slice-Admin-Password-1");
        settings.put("CHECKIT_HTTP_HOST", "127.0.0.1");
        settings.put("CHECKIT_HTTP_PORT", "0");
        settings.put("CHECKIT_CSRF_SECRET", "Dummy-Slice-CSRF-secret-123456789");
        return settings;
    }

    private static void assertStaticSecurityHeaders(HttpResponse<String> response) {
        assertEquals("default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
                response.headers().firstValue("Content-Security-Policy").orElseThrow());
        assertEquals("nosniff", response.headers().firstValue("X-Content-Type-Options").orElseThrow());
        assertEquals("no-referrer", response.headers().firstValue("Referrer-Policy").orElseThrow());
    }
}
