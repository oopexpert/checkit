package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.ApiAccess;
import de.oopexpert.checkit.adapters.inbound.http.routing.RouteRole;
import de.oopexpert.checkit.adapters.inbound.http.security.CsrfProtection;
import de.oopexpert.checkit.adapters.inbound.http.security.OriginGuard;
import de.oopexpert.checkit.adapters.inbound.http.security.SecurityContextWrapper;
import de.oopexpert.checkit.adapters.inbound.http.security.SessionCookies;

import de.oopexpert.checkit.support.Http;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.checkit.application.AuthService;
import de.oopexpert.checkit.application.SessionContext;
import de.oopexpert.checkit.domain.identity.SessionToken;
import io.javalin.Javalin;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import io.javalin.router.HandlerWrapper;
import io.javalin.security.Roles;

@Tag("server")
class RouteProtectionTest {
    @AfterEach void clearSettings() {
        System.clearProperty(Settings.CSRF_SECRET);
        System.clearProperty(Settings.ALLOWED_ORIGINS);
    }

    @Test void newMutatingRouteWithoutHandlerCheckRespondsForbidden() throws Exception {
        System.setProperty(Settings.CSRF_SECRET, "Dummy-CSRF-secret-for-tests-123456789");
        System.setProperty(Settings.ALLOWED_ORIGINS, "https://trusted.example");
        Settings settings = new Settings();
        SessionContext session = new SessionContext(new AuthService(new AuthenticationPort() {
            @Override public void unbind() { }
            @Override public boolean bind(SessionToken token) { return false; }
        }, new de.oopexpert.checkit.ClientAccessPort() { }));
        CsrfProtection csrf = new CsrfProtection(new SessionCookies(settings), session, settings);
        JsonSupport json = new JsonSupport();
        ExceptionMapper exceptions = new ExceptionMapper(json);
        Javalin app = Javalin.create(config -> {
            config.routes.before(new OriginGuard(settings, csrf)::before);
            config.router.handlerWrapper(new SecurityContextWrapper(session, new SessionCookies(settings)));
            ApiAccess access = new ApiAccess();
            access.get(config.routes, "/csrf-seed", ctx -> ctx.result(csrf.token(ctx)), RouteRole.PUBLIC);
            access.post(config.routes, "/new-mutation", ctx -> ctx.status(204), RouteRole.SESSION_OPTIONAL);
            access.put(config.routes, "/new-put", ctx -> ctx.status(204), RouteRole.SESSION_OPTIONAL);
            access.patch(config.routes, "/new-patch", ctx -> ctx.status(204), RouteRole.SESSION_OPTIONAL);
            config.routes.exception(Exception.class, exceptions::handle);
        }).start(0);
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + app.port() + "/new-mutation"))
                    .timeout(Duration.ofSeconds(5)).header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString("{}"))
                    .build();
            HttpResponse<String> response = Http.send(request);
            assertEquals(403, response.statusCode());
            assertTrue(response.body().contains("\"type\":\"about:blank\""));
            assertTrue(response.body().contains("\"status\":403"));
            assertTrue(response.body().contains("\"code\":\"CSRF_INVALID\""));
            assertTrue(response.body().matches("(?s).*\"requestId\":\"[0-9a-f]{8}\".*"));
            assertFalse(response.body().contains("\"fieldErrors\""));

            HttpResponse<String> csrfSeed = Http.send(HttpRequest.newBuilder(
                            URI.create("http://127.0.0.1:" + app.port() + "/csrf-seed")).GET().build(),
                    Duration.ofSeconds(5));
            String csrfCookie = csrfSeed.headers().firstValue("Set-Cookie").orElseThrow().split(";", 2)[0];
            HttpRequest foreignOrigin = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + app.port() + "/new-mutation"))
                    .timeout(Duration.ofSeconds(5)).header("Origin", "https://attacker.example")
                    .header("Cookie", csrfCookie).header("X-CSRF-Token", csrfSeed.body())
                    .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString("{}"))
                    .build();
            HttpResponse<String> originResponse = Http.send(foreignOrigin);
            assertEquals(403, originResponse.statusCode());
            assertTrue(originResponse.body().contains("\"type\":\"about:blank\""));
            assertTrue(originResponse.body().contains("\"status\":403"));
            assertTrue(originResponse.body().contains("\"code\":\"CSRF_INVALID\""));
            assertTrue(originResponse.body().matches("(?s).*\"requestId\":\"[0-9a-f]{8}\".*"));

            for (String method : new String[] {"PUT", "PATCH"}) {
                HttpRequest.Builder requestWithProof = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + app.port()
                                + (method.equals("PUT") ? "/new-put" : "/new-patch")))
                        .timeout(Duration.ofSeconds(5)).header("Origin", "https://trusted.example")
                        .header("Cookie", csrfCookie).header("X-CSRF-Token", csrfSeed.body())
                        .header("Content-Type", "application/json");
                HttpRequest mutation = method.equals("PUT")
                        ? requestWithProof.PUT(HttpRequest.BodyPublishers.ofString("{}")).build()
                        : requestWithProof.method("PATCH", HttpRequest.BodyPublishers.ofString("{}")).build();
                assertEquals(204, Http.send(mutation).statusCode(), method);
            }

            HttpRequest unknownMutation = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + app.port() + "/unknown-mutation"))
                    .timeout(Duration.ofSeconds(5)).header("Content-Type", "application/json")
                    .PUT(HttpRequest.BodyPublishers.ofString("{}")).build();
            HttpResponse<String> unknownResponse = Http.send(unknownMutation);
            assertEquals(403, unknownResponse.statusCode());
            assertTrue(unknownResponse.body().contains("\"code\":\"CSRF_INVALID\""));
        } finally {
            app.stop();
        }
    }

    @Test void routeWithoutRoleRequiresSession() throws Exception {
        Settings settings = new Settings();
        SessionContext session = new SessionContext(new AuthService(new AuthenticationPort() {
            @Override public void unbind() { }
            @Override public boolean bind(SessionToken token) { return false; }
        }, new de.oopexpert.checkit.ClientAccessPort() { }));
        ApiAccess access = new ApiAccess();
        JsonSupport json = new JsonSupport();
        Javalin app = Javalin.create(config -> {
            config.router.handlerWrapper(new SecurityContextWrapper(session, new SessionCookies(settings)));
            access.get(config.routes, "/new-private", ctx -> ctx.status(204));
            config.routes.exception(Exception.class, new ExceptionMapper(json)::handle);
        }).start(0);
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + app.port() + "/new-private"))
                    .timeout(Duration.ofSeconds(5)).GET().build();
            HttpResponse<String> response = Http.send(request);
            assertEquals(401, response.statusCode());
            assertTrue(response.body().contains("\"type\":\"about:blank\""));
            assertTrue(response.body().contains("\"status\":401"));
            assertTrue(response.body().contains("\"code\":\"NOT_AUTHENTICATED\""));
            assertTrue(response.body().matches("(?s).*\"requestId\":\"[0-9a-f]{8}\".*"));
        } finally {
            app.stop();
        }
    }

    @Test void javalinPopulatesEndpointRolesMetadataSeenByHandlerWrapper() throws Exception {
        Settings settings = new Settings();
        AtomicReference<Boolean> rolesMetadataPresent = new AtomicReference<>(false);
        Javalin app = Javalin.create(config -> {
            config.router.handlerWrapper((HandlerWrapper) endpoint -> {
                rolesMetadataPresent.set(endpoint.metadata(Roles.class) != null);
                return endpoint.handler;
            });
            config.routes.get("/metadata-public", ctx -> ctx.status(204), RouteRole.PUBLIC);
        }).start(0);
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + app.port() + "/metadata-public"))
                    .timeout(Duration.ofSeconds(5)).GET().build();
            Http.send(request);
            assertTrue(rolesMetadataPresent.get(), "Endpoint.metadata(Roles.class) should be populated on a routed request");
        } finally {
            app.stop();
        }
    }
}
