package de.oopexpert.checkit.adapters.inbound.http.security;

import de.oopexpert.checkit.adapters.inbound.http.problem.HttpProblemException;
import de.oopexpert.checkit.adapters.inbound.http.routing.RouteRole;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.application.AuthService;
import de.oopexpert.checkit.application.SessionContext;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.identity.SessionToken;
import de.oopexpert.checkit.support.LogCapture;
import io.javalin.http.Context;
import io.javalin.http.Handler;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.lang.reflect.Proxy;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.Set;
import org.junit.jupiter.api.Test;

class SecurityContextWrapperTest {
    @Test void publicRouteDoesNotBindOrUnbind() throws Exception {
        RecordingAuthentication authentication = new RecordingAuthentication();
        Handler handler = wrapper(authentication).secure(RouteRole.PUBLIC, context -> { });
        handler.handle(contextWithRoles(null, Set.of(RouteRole.PUBLIC)));
        assertEquals(0, authentication.unbinds);
    }
    @Test void optionalRouteUnbindsWhenHandlerThrows() {
        RecordingAuthentication authentication = new RecordingAuthentication();
        Handler handler = wrapper(authentication).secure(RouteRole.SESSION_OPTIONAL,
                context -> { throw new IllegalStateException("dummy failure"); });
        assertThrows(IllegalStateException.class, () -> handler.handle(contextWithRoles(null, Set.of(RouteRole.SESSION_OPTIONAL))));
        assertEquals(1, authentication.unbinds);
    }
    @Test void requiredRouteWithoutCookieRejectsAndUnbinds() {
        RecordingAuthentication authentication = new RecordingAuthentication();
        Handler handler = wrapper(authentication).secure(null, context -> { });
        assertThrows(HttpProblemException.class, () -> handler.handle(contextWithRoles(null, Set.of())));
        assertEquals(1, authentication.unbinds);
    }
    @Test void requiredRouteWithRevokedCookieRejectsAsExpiredAndUnbinds() {
        RecordingAuthentication authentication = new RecordingAuthentication();
        authentication.bound = false;
        Handler handler = wrapper(authentication).secure(RouteRole.SESSION_REQUIRED, context -> { });
        HttpProblemException failure = assertThrows(HttpProblemException.class,
                () -> handler.handle(contextWithRoles("old-revoked-token", Set.of(RouteRole.SESSION_REQUIRED))));
        assertEquals(401, failure.status());
        assertEquals("SESSION_EXPIRED", failure.code());
        assertEquals(1, authentication.unbinds);
    }

    @Test void bindingFailureDoesNotExposeTokenInLogsOrError() {
        String secret = "distinctive-bind-failure-session-token";
        RecordingAuthentication authentication = new RecordingAuthentication();
        authentication.bindFailure = new IllegalStateException(secret);
        Handler handler = wrapper(authentication).secure(RouteRole.SESSION_REQUIRED, context -> { });

        try (LogCapture logs = new LogCapture()) {
            HttpProblemException failure = assertThrows(HttpProblemException.class,
                    () -> handler.handle(contextWithRoles(secret, Set.of(RouteRole.SESSION_REQUIRED))));

            assertEquals("SESSION_EXPIRED", failure.code());
            assertEquals(1, authentication.unbinds);
            assertEquals(1, authentication.binds);
            org.junit.jupiter.api.Assertions.assertFalse(logs.text().contains(secret));
            org.junit.jupiter.api.Assertions.assertFalse(failure.toString().contains(secret));
        }
    }
    private SecurityContextWrapper wrapper(RecordingAuthentication authentication) {
        var settings = new de.oopexpert.checkit.adapters.shared.Settings();
        var cookies = new SessionCookies(settings);
        var session = new SessionContext(new AuthService(authentication, new de.oopexpert.checkit.ClientAccessPort() { }));
        return new SecurityContextWrapper(session, cookies);
    }
    @Test void usesDeclaredRoleOfEndpoint() throws Exception {
        RecordingAuthentication authentication = new RecordingAuthentication();
        Handler optional = wrapper(authentication).secure(RouteRole.SESSION_OPTIONAL, context -> { });
        optional.handle(contextWithRoles("session-token", Set.of(RouteRole.SESSION_OPTIONAL)));
        assertEquals(1, authentication.binds);
        assertEquals(1, authentication.unbinds);
    }

    @Test void endpointWithoutRoleRequiresSession() {
        RecordingAuthentication authentication = new RecordingAuthentication();
        Handler handler = wrapper(authentication).secure(null, context -> { });
        HttpProblemException failure = assertThrows(HttpProblemException.class,
                () -> handler.handle(contextWithRoles(null, Set.of())));
        assertEquals("NOT_AUTHENTICATED", failure.code());
    }

    @Test void loginNoBindDoesNotBindSessionAndClearsCookie() throws Exception {
        RecordingAuthentication authentication = new RecordingAuthentication();
        AtomicInteger sessionCookieClears = new AtomicInteger();
        Handler login = wrapper(authentication).secure(RouteRole.LOGIN_NO_BIND, context -> { });
        login.handle(contextWithRoles("old-session", Set.of(), sessionCookieClears));
        assertEquals(0, authentication.binds);
        assertEquals(1, sessionCookieClears.get());
        assertEquals(1, authentication.unbinds);
    }

    private Context contextWithRoles(String token, Set<RouteRole> roles) {
        return contextWithRoles(token, roles, new AtomicInteger());
    }

    private Context contextWithRoles(String token, Set<RouteRole> roles, AtomicInteger sessionCookieClears) {
        HttpServletResponse response = (HttpServletResponse) Proxy.newProxyInstance(HttpServletResponse.class.getClassLoader(),
                new Class<?>[] {HttpServletResponse.class}, (proxy, method, args) -> {
                    if (method.getName().equals("addHeader") && args[1] instanceof String value
                            && value.startsWith(SessionCookies.SESSION + "=;")) sessionCookieClears.incrementAndGet();
                    return null;
                });
        HttpServletRequest request = (HttpServletRequest) Proxy.newProxyInstance(HttpServletRequest.class.getClassLoader(),
                new Class<?>[] {HttpServletRequest.class}, (proxy, method, args) -> method.getName().equals("getMethod") ? "GET" : null);
        return (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class}, (proxy, method, args) -> {
            if (method.getName().equals("cookie") && args[0] instanceof String name && name.equals(SessionCookies.SESSION)) return token;
            if (method.getName().equals("cookie")) return null;
            if (method.getName().equals("res")) return response;
            if (method.getName().equals("req")) return request;
            return proxy;
        });
    }
    private static class RecordingAuthentication extends AuthenticationPort {
        private int unbinds;
        private int binds;
        private boolean bound = true;
        private RuntimeException bindFailure;
        public RecordingAuthentication() { }
        @Override public AuthenticatedUser login(String username, String password) { return null; }
        @Override public boolean bind(SessionToken token) {
            binds++;
            if (bindFailure != null) throw bindFailure;
            return bound;
        }
        @Override public AuthenticatedUser currentUser() { return null; }
        @Override public void logout() { unbinds++; }
        @Override public void unbind() { unbinds++; }
        @Override public SessionToken issueToken() { return null; }
        @Override public void revoke(SessionToken token) { }
    }
}
