package de.oopexpert.checkit.adapters.inbound.http.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.checkit.domain.identity.SessionToken;
import io.javalin.http.Context;
import io.javalin.http.Cookie;
import jakarta.servlet.http.HttpServletResponse;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class SessionCookiesTest {
    @AfterEach void clear() { System.clearProperty(Settings.COOKIE_SECURE); }
    @Test void sessionCookieHasHttpOnlyStrictSecureAndEightHours() {
        System.setProperty(Settings.COOKIE_SECURE, "true");
        AtomicReference<Cookie> cookie = new AtomicReference<>();
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class},
                (proxy, method, args) -> { if (method.getName().equals("cookie") && args[0] instanceof Cookie value) cookie.set(value); return proxy; });
        new SessionCookies(new Settings()).setSession(context, new SessionToken("opaque-test-token"));
        assertEquals(SessionCookies.SESSION, cookie.get().getName());
        assertEquals("opaque-test-token", cookie.get().getValue());
        assertEquals(SessionCookies.SESSION_MAX_AGE, cookie.get().getMaxAge());
        assertTrue(cookie.get().isHttpOnly());
        assertTrue(cookie.get().getSecure());
        assertEquals(io.javalin.http.SameSite.STRICT, cookie.get().getSameSite());
    }

    @Test void logoutClearsBothSessionAndCsrfCookies() {
        List<String> headers = new ArrayList<>();
        HttpServletResponse response = (HttpServletResponse) Proxy.newProxyInstance(HttpServletResponse.class.getClassLoader(),
                new Class<?>[] {HttpServletResponse.class}, (proxy, method, args) -> {
                    if (method.getName().equals("addHeader")) headers.add((String) args[1]);
                    return null;
                });
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class},
                (proxy, method, args) -> {
                    if (method.getName().equals("res")) return response;
                    return proxy;
                });

        SessionCookies cookies = new SessionCookies(new Settings());
        cookies.clearSession(context);
        cookies.clearCsrf(context);

        assertTrue(headers.contains("checkit_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict"));
        assertTrue(headers.contains("checkit_csrf=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict"));
    }
}
