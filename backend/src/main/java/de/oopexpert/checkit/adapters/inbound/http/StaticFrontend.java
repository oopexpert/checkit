package de.oopexpert.checkit.adapters.inbound.http;

import io.javalin.config.JavalinConfig;
import io.javalin.http.staticfiles.Location;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Registriert die optionale Frontend-Statik, ohne API-Endpunkte im Routeninventar anzulegen. */
final class StaticFrontend {

    private static final Logger LOG = LoggerFactory.getLogger(StaticFrontend.class);
    private static final String INDEX_PATH = "static/index.html";
    private static final String CACHE_CONTROL = "Cache-Control";
    private static final String IMMUTABLE_CACHE = "public, max-age=31536000, immutable";
    private static final String NO_CACHE = "no-cache";

    private StaticFrontend() {}

    static void configure(JavalinConfig config, ExceptionMapper exceptionMapper) {
        String indexHtml = readIndexHtml();
        if (indexHtml == null) {
            LOG.info("Kein Frontend unter /static/index.html im Klassenpfad; statische Auslieferung deaktiviert");
            return;
        }

        config.staticFiles.add(staticFiles -> {
            staticFiles.hostedPath = "/";
            staticFiles.directory = "/static/";
            staticFiles.location = Location.CLASSPATH;
            staticFiles.skipFileFunction = request -> isAssetPath(requestPath(request));
            staticFiles.headers = Map.of(
                    CACHE_CONTROL, NO_CACHE,
                    "Content-Security-Policy",
                    "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
                    "X-Content-Type-Options", "nosniff",
                    "Referrer-Policy", "no-referrer");
        });
        config.staticFiles.add(staticFiles -> {
            staticFiles.hostedPath = "/assets";
            staticFiles.directory = "/static/assets/";
            staticFiles.location = Location.CLASSPATH;
            staticFiles.headers = Map.of(
                    CACHE_CONTROL, IMMUTABLE_CACHE,
                    "Content-Security-Policy",
                    "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
                    "X-Content-Type-Options", "nosniff",
                    "Referrer-Policy", "no-referrer");
        });
        config.spaRoot.addHandler("/", ctx -> {
            if (!ctx.method().name().equals("GET")) {
                return;
            }
            if (isApiPath(ctx.path())) {
                exceptionMapper.handleStatus(ctx, 404);
                return;
            }
            if (isAssetPath(ctx.path())) {
                ctx.status(404);
                return;
            }
            ctx.header(CACHE_CONTROL, NO_CACHE);
            ctx.html(indexHtml);
        });
    }

    private static String readIndexHtml() {
        ClassLoader classLoader = Thread.currentThread().getContextClassLoader();
        try (InputStream index = classLoader.getResourceAsStream(INDEX_PATH)) {
            return index == null ? null : new String(index.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException exception) {
            throw new IllegalStateException("Frontend-Einstiegsseite konnte nicht gelesen werden", exception);
        }
    }

    private static boolean isApiPath(String path) {
        return path.equals("/api") || path.startsWith("/api/");
    }

    private static boolean isAssetPath(String path) {
        return path.equals("/assets") || path.startsWith("/assets/");
    }

    private static String requestPath(HttpServletRequest request) {
        return request.getRequestURI().substring(request.getContextPath().length());
    }
}
