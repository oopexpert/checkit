package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.application.SessionContext;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Handler;
import io.javalin.router.Endpoint;
import io.javalin.router.HandlerWrapper;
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
        return context -> {
            RouteRole role = roleFor(endpoint);
            if (role == RouteRole.PUBLIC) {
                endpoint.handler.handle(context);
                return;
            }
            String token = cookies.session(context);
            try {
                boolean authenticated = false;
                if (token != null && !AuthController.LOGIN_PATH.equals(endpoint.path)) {
                    try {
                        authenticated = session.bind(token);
                    } catch (RuntimeException failure) {
                        LOG.warn("Sitzung konnte nicht gebunden werden: {}", failure.getClass().getSimpleName());
                    }
                }
                if (role == RouteRole.SESSION_REQUIRED && !authenticated) {
                    if (token != null) cookies.clearSession(context);
                    throw new HttpProblemException(401, token == null ? "NOT_AUTHENTICATED" : "SESSION_EXPIRED");
                }
                if (AuthController.LOGIN_PATH.equals(endpoint.path)) cookies.clearSession(context);
                endpoint.handler.handle(context);
            } finally {
                session.unbind();
            }
        };
    }

    private RouteRole roleFor(Endpoint endpoint) {
        if (endpoint.path.equals("/api/health") || endpoint.path.equals("/api/policies")) return RouteRole.PUBLIC;
        if (endpoint.path.equals(AuthController.SESSION_PATH) || endpoint.path.equals(AuthController.LOGIN_PATH)
                || endpoint.path.equals(AuthController.LOGOUT_PATH)) {
            return RouteRole.SESSION_OPTIONAL;
        }
        if (endpoint.path.equals("*") || !endpoint.path.startsWith("/api/")) return RouteRole.PUBLIC;
        return endpoint.path.startsWith("/api/") ? RouteRole.SESSION_REQUIRED : RouteRole.PUBLIC;
    }
}
