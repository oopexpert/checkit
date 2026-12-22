package de.oopexpert.checkit.adapters.inbound.http.security;

import de.oopexpert.checkit.adapters.inbound.http.problem.HttpProblemException;
import de.oopexpert.checkit.adapters.inbound.http.routing.RouteRole;


import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.application.SessionContext;
import de.oopexpert.checkit.domain.identity.SessionToken;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Handler;
import io.javalin.router.Endpoint;
import io.javalin.router.HandlerWrapper;
import io.javalin.security.Roles;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Injectable
public class SecurityContextWrapper implements HandlerWrapper {
    private static final Logger LOG = LoggerFactory.getLogger(SecurityContextWrapper.class);
    private final SessionContext session;
    private final SessionCookies cookies;
    public SecurityContextWrapper(SessionContext session, SessionCookies cookies) {
        this.session = session;
        this.cookies = cookies;
    }

    @Override
    public Handler wrap(Endpoint endpoint) {
        if (!endpoint.method.isHttpMethod()) return endpoint.handler;
        Roles roles = endpoint.metadata(Roles.class);
        RouteRole declaredRole = roles == null ? null : roles.getRoles().stream()
                .filter(RouteRole.class::isInstance)
                .map(RouteRole.class::cast)
                .findFirst()
                .orElse(null);
        return secure(declaredRole, endpoint.handler);
    }

    public Handler secure(RouteRole role, Handler handler) {
        RouteRole effectiveRole = role == null ? RouteRole.SESSION_REQUIRED : role;
        RolePolicy policy = switch (effectiveRole) {
            case PUBLIC -> new RolePolicy(true, false, false, false);
            case SESSION_OPTIONAL -> new RolePolicy(false, false, true, false);
            case LOGIN_NO_BIND -> new RolePolicy(false, false, false, true);
            case SESSION_REQUIRED -> new RolePolicy(false, true, true, false);
        };
        return context -> {
            if (policy.publicRoute()) {
                handler.handle(context);
                return;
            }
            SessionToken token = cookies.sessionCookie(context);
            try {
                boolean authenticated = false;
                if (token != null && policy.bindSession()) {
                    try {
                        authenticated = session.bind(token);
                    } catch (RuntimeException failure) {
                        LOG.warn("Sitzung konnte nicht gebunden werden: {}", failure.getClass().getSimpleName());
                    }
                }
                if (policy.sessionRequired() && !authenticated) {
                    if (token != null && !policy.clearSessionCookie()) cookies.clearSession(context);
                    throw new HttpProblemException(401, token == null ? ErrorCodes.NOT_AUTHENTICATED : ErrorCodes.SESSION_EXPIRED);
                }
                if (policy.clearSessionCookie()) cookies.clearSession(context);
                handler.handle(context);
            } finally {
                session.unbind();
            }
        };
    }

    private record RolePolicy(boolean publicRoute, boolean sessionRequired, boolean bindSession, boolean clearSessionCookie) { }

}
