package de.oopexpert.checkit.adapters.inbound.http.security;

import de.oopexpert.checkit.adapters.inbound.http.problem.HttpProblemException;

import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.checkit.application.AuthService;
import de.oopexpert.checkit.application.SessionContext;
import io.javalin.http.Context;
import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class CsrfProtectionTest {
    @AfterEach void clear() { System.clearProperty(Settings.CSRF_SECRET); }
    @Test void tokenIsBoundToBrowserCookieAndValidated() {
        System.setProperty(Settings.CSRF_SECRET, "Dummy-CSRF-secret-for-tests-123456789");
        Map<String, String> cookies = new HashMap<>();
        Map<String, String> headers = new HashMap<>();
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class}, (proxy, method, args) -> {
            if (method.getName().equals("cookie") && args.length == 1 && args[0] instanceof String name) return cookies.get(name);
            if (method.getName().equals("cookie") && args.length == 1 && args[0] instanceof io.javalin.http.Cookie cookie) {
                cookies.put(cookie.getName(), cookie.getValue());
                return proxy;
            }
            if (method.getName().equals("header")) return headers.get(args[0]);
            return proxy;
        });
        SessionContext session = new SessionContext(new AuthService(new AuthenticationPort() { }, new de.oopexpert.checkit.ClientAccessPort() { }));
        CsrfProtection csrf = new CsrfProtection(new SessionCookies(new Settings()), session, new Settings());
        String token = csrf.token(context);
        headers.put("X-CSRF-Token", token);
        csrf.requireValid(context);
        headers.put("X-CSRF-Token", "different-token");
        assertThrows(HttpProblemException.class, () -> csrf.requireValid(context));
        cookies.put(SessionCookies.CSRF, "other-browser-cookie");
        headers.put("X-CSRF-Token", token);
        assertThrows(HttpProblemException.class, () -> csrf.requireValid(context));
    }
}
