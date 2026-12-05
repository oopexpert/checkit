package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Set;

@Injectable
public class OriginGuard {
    private final Set<String> allowedOrigins;
    private final CsrfProtection csrf;
    public OriginGuard(Settings settings, CsrfProtection csrf) {
        this.allowedOrigins = settings.allowedOrigins();
        this.csrf = csrf;
    }
    public void before(Context context) {
        if (Set.of("GET", "HEAD", "OPTIONS").contains(context.method().name()) || !context.path().startsWith("/api/")) return;
        String origin = context.header("Origin");
        if (origin != null && !allowedOrigins.contains(origin)) throw new HttpProblemException(403, "CSRF_INVALID");
        if (!AuthController.LOGIN_PATH.equals(context.path())) csrf.requireValid(context);
    }
}
