package de.oopexpert.checkit.adapters.inbound.http.security;

import de.oopexpert.checkit.adapters.inbound.http.problem.HttpProblemException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.checkit.application.AuthService;
import de.oopexpert.checkit.application.SessionContext;
import io.javalin.http.Context;
import java.lang.reflect.Proxy;
import jakarta.servlet.http.HttpServletRequest;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class OriginGuardTest {
    @AfterEach void clearSettings() {
        System.clearProperty(Settings.CSRF_SECRET);
        System.clearProperty(Settings.ALLOWED_ORIGINS);
    }

    @Test void rejectsForeignOriginWithCsrfInvalid() {
        System.setProperty(Settings.CSRF_SECRET, "Dummy-CSRF-secret-for-tests-123456789");
        System.setProperty(Settings.ALLOWED_ORIGINS, "https://trusted.example");
        TestContext request = context("POST", "https://attacker.example");
        request.headers().put("X-CSRF-Token", request.csrf().token(request.context()));
        HttpProblemException failure = assertThrows(HttpProblemException.class,
                () -> new OriginGuard(new Settings(), request.csrf()).before(request.context()));
        assertEquals(403, failure.status());
        assertEquals("CSRF_INVALID", failure.code());
    }

    @Test void everyMutatingMethodNeedsProof() {
        for (String method : new String[] {"POST", "PUT", "PATCH", "DELETE"}) {
            HttpProblemException failure = assertThrows(HttpProblemException.class,
                    () -> {
                        TestContext request = context(method, null);
                        new OriginGuard(new Settings(), request.csrf()).before(request.context());
                    }, method);
            assertEquals(403, failure.status(), method);
            assertEquals("CSRF_INVALID", failure.code(), method);
        }
    }

    @Test void safeMethodsPassWithoutProof() {
        for (String method : new String[] {"GET", "HEAD", "OPTIONS"}) {
            TestContext request = context(method, null);
            assertDoesNotThrow(() -> new OriginGuard(new Settings(), request.csrf()).before(request.context()), method);
        }
    }

    private TestContext context(String method, String origin) {
        Map<String, String> cookies = new HashMap<>();
        Map<String, String> headers = new HashMap<>();
        headers.put("Origin", origin);
        HttpServletRequest request = (HttpServletRequest) Proxy.newProxyInstance(HttpServletRequest.class.getClassLoader(),
                new Class<?>[] {HttpServletRequest.class}, (proxy, called, args) -> called.getName().equals("getMethod") ? method : null);
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class}, (proxy, called, args) -> {
            if (called.getName().equals("req")) return request;
            if (called.getName().equals("path")) return "/mutation";
            if (called.getName().equals("header")) return headers.get(args[0]);
            if (called.getName().equals("cookie") && args.length == 1 && args[0] instanceof String name) return cookies.get(name);
            if (called.getName().equals("cookie") && args.length == 1 && args[0] instanceof io.javalin.http.Cookie cookie) {
                cookies.put(cookie.getName(), cookie.getValue());
            }
            return proxy;
        });
        Settings settings = new Settings();
        SessionCookies sessionCookies = new SessionCookies(settings);
        SessionContext session = new SessionContext(new AuthService(new AuthenticationPort() { }, new de.oopexpert.checkit.ClientAccessPort() { }));
        return new TestContext(context, headers, new CsrfProtection(sessionCookies, session, settings));
    }

    private record TestContext(Context context, Map<String, String> headers, CsrfProtection csrf) { }
}
