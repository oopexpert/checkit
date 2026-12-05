package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.application.AuthService;
import de.oopexpert.checkit.application.SessionContext;
import de.oopexpert.checkit.domain.AuthenticatedUser;
import io.javalin.http.Context;
import io.javalin.http.Handler;
import io.javalin.http.HandlerType;
import io.javalin.router.Endpoint;
import jakarta.servlet.http.HttpServletResponse;
import java.lang.reflect.Proxy;
import java.util.Set;
import org.junit.jupiter.api.Test;

class SecurityContextWrapperTest {
    @Test void publicRouteDoesNotBindOrUnbind() throws Exception {
        RecordingAuthentication authentication = new RecordingAuthentication();
        Handler handler = wrapper(authentication).wrap(new Endpoint(HandlerType.GET, "/api/health", context -> { }));
        handler.handle(context());
        assertEquals(0, authentication.unbinds);
    }
    @Test void optionalRouteUnbindsWhenHandlerThrows() {
        RecordingAuthentication authentication = new RecordingAuthentication();
        Handler handler = wrapper(authentication).wrap(new Endpoint(HandlerType.POST, AuthController.LOGIN_PATH,
                context -> { throw new IllegalStateException("dummy failure"); }));
        assertThrows(IllegalStateException.class, () -> handler.handle(context()));
        assertEquals(1, authentication.unbinds);
    }
    @Test void requiredRouteWithoutCookieRejectsAndUnbinds() {
        RecordingAuthentication authentication = new RecordingAuthentication();
        Handler handler = wrapper(authentication).wrap(new Endpoint(HandlerType.GET, "/api/private", context -> { }));
        assertThrows(HttpProblemException.class, () -> handler.handle(context()));
        assertEquals(1, authentication.unbinds);
    }
    @Test void requiredRouteWithRevokedCookieRejectsAsExpiredAndUnbinds() {
        RecordingAuthentication authentication = new RecordingAuthentication();
        authentication.bound = false;
        Handler handler = wrapper(authentication).wrap(new Endpoint(HandlerType.GET, "/api/private", context -> { }));
        HttpProblemException failure = assertThrows(HttpProblemException.class,
                () -> handler.handle(contextWithCookie("old-revoked-token")));
        assertEquals(401, failure.status());
        assertEquals("SESSION_EXPIRED", failure.code());
        assertEquals(1, authentication.unbinds);
    }
    private SecurityContextWrapper wrapper(RecordingAuthentication authentication) {
        return new SecurityContextWrapper(new SessionContext(new AuthService(authentication)),
                new SessionCookies(new de.oopexpert.checkit.adapters.shared.Settings()));
    }
    private Context context() {
        return contextWithCookie(null);
    }
    private Context contextWithCookie(String token) {
        HttpServletResponse response = (HttpServletResponse) Proxy.newProxyInstance(HttpServletResponse.class.getClassLoader(),
                new Class<?>[] {HttpServletResponse.class}, (proxy, method, args) -> null);
        return (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class}, (proxy, method, args) -> {
            if (method.getName().equals("cookie") && args[0] instanceof String name && name.equals(SessionCookies.SESSION)) return token;
            if (method.getName().equals("cookie")) return null;
            if (method.getName().equals("res")) return response;
            if (method.getName().equals("routeRoles")) return Set.of();
            return proxy;
        });
    }
    private static class RecordingAuthentication extends AuthenticationPort {
        private int unbinds;
        private boolean bound = true;
        public RecordingAuthentication() { }
        @Override public AuthenticatedUser login(String username, String password) { return null; }
        @Override public boolean bind(String token) { return bound; }
        @Override public AuthenticatedUser currentUser() { return null; }
        @Override public void logout() { unbinds++; }
        @Override public void unbind() { unbinds++; }
        @Override public String issueToken() { return null; }
        @Override public String currentToken() { return null; }
        @Override public void revoke(String token) { }
    }
}
