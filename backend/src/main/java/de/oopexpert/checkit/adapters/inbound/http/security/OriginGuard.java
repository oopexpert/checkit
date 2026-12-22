package de.oopexpert.checkit.adapters.inbound.http.security;

import de.oopexpert.checkit.adapters.inbound.http.problem.HttpProblemException;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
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
        if (Set.of("GET", "HEAD", "OPTIONS").contains(context.req().getMethod())) return;
        String origin = context.header("Origin");
        requireAllowedOrigin(origin);
        csrf.requireValid(context);
    }

    private void requireAllowedOrigin(String origin) {
        if (origin != null && !allowedOrigins.contains(origin)) throw new HttpProblemException(403, ErrorCodes.CSRF_INVALID);
    }
}
