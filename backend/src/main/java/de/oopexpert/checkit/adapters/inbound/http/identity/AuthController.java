package de.oopexpert.checkit.adapters.inbound.http.identity;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.problem.HttpProblemException;
import de.oopexpert.checkit.adapters.inbound.http.security.CsrfProtection;
import de.oopexpert.checkit.adapters.inbound.http.security.SessionCookies;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.application.AuthService;
import de.oopexpert.checkit.application.SessionContext;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.identity.SessionToken;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Map;

@Injectable
public class AuthController {
    public static final String SESSION_PATH = "/api/auth/session";
    public static final String LOGIN_PATH = "/api/auth/login";
    public static final String LOGOUT_PATH = "/api/auth/logout";
    public static final String PASSWORD_PATH = "/api/auth/password";
    private final AuthService auth;
    private final SessionContext session;
    private final SessionCookies cookies;
    private final CsrfProtection csrf;
    private final JsonSupport json;

    public AuthController(AuthService auth, SessionContext session, SessionCookies cookies, CsrfProtection csrf, JsonSupport json) {
        this.auth = auth;
        this.session = session;
        this.cookies = cookies;
        this.csrf = csrf;
        this.json = json;
    }

    public void session(Context context) {
        AuthenticatedUser user = null;
        boolean expired = false;
        SessionToken oldToken = cookies.sessionCookie(context);
        if (oldToken != null) {
            try {
                if (!session.bind(oldToken)) expired = true;
                else {
                    try {
                        user = session.currentUser();
                    } catch (de.oopexpert.checkit.domain.identity.PasswordChangeRequiredException required) {
                        String username = session.usernameForCurrentSession();
                        user = new AuthenticatedUser(username, true, false, false);
                    }
                }
            } catch (RuntimeException failure) {
                expired = true;
            } finally {
                session.unbind();
            }
        }
        if (expired) cookies.clearSession(context);
        String csrfToken = expired ? csrf.rotateAndIssue(context, null) : csrf.token(context);
        Map<String, Object> response = new java.util.LinkedHashMap<>();
        response.put("authenticated", user != null);
        response.put("sessionExpired", expired);
        response.put("csrfToken", csrfToken);
        if (user != null) response.put("user", userView(user));
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(response));
    }

    public void login(Context context) {
        LoginRequest request = json.read(context, LoginRequest.class);
        AuthenticatedUser user;
        SessionToken previousToken = cookies.sessionCookie(context);
        auth.logout();
        try {
            if (previousToken != null) auth.revoke(previousToken);
            user = auth.login(request.username(), request.password());
        } catch (de.oopexpert.checkit.domain.shared.ValidationException validation) {
            throw validation;
        } catch (de.oopexpert.checkit.domain.identity.AuthenticationFailedException failure) {
            throw failure;
        } catch (RuntimeException failure) {
            throw new HttpProblemException(503, ErrorCodes.SERVICE_UNAVAILABLE);
        }
        try {
            SessionToken token = auth.issueToken();
            cookies.setSession(context, token);
            String rotatedCsrfToken = csrf.rotateAndIssue(context, token);
            context.contentType(JsonSupport.CONTENT_TYPE)
                    .result(json.write(Map.of("user", userView(user), "csrfToken", rotatedCsrfToken)));
        } catch (RuntimeException failure) {
            throw new HttpProblemException(503, ErrorCodes.SERVICE_UNAVAILABLE);
        } finally {
            auth.logout();
            if (context.statusCode() != 200) {
                cookies.clearSession(context);
                cookies.clearCsrf(context);
            }
        }
    }

    public void logout(Context context) {
        auth.logout(cookies.sessionCookie(context));
        cookies.clearSession(context);
        cookies.clearCsrf(context);
        String csrfToken = csrf.rotateAndIssue(context, null);
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("csrfToken", csrfToken)));
    }

    public void changePassword(Context context) {
        PasswordRequest request = json.read(context, PasswordRequest.class);
        auth.changePassword(request.currentPassword(), request.newPassword());
        context.status(204);
    }

    private static Map<String, Object> userView(AuthenticatedUser user) {
        return Map.of("username", user.username(), "passwordChangeRequired", user.passwordChangeRequired(),
                "permissions", Map.of("manageUsers", user.canManageUsers(), "manageClients", user.canManageClients(),
                        "myClients", !user.canManageClients()
                                && !de.oopexpert.checkit.AuthenticationPort.SYSTEM_ADMIN_USERNAME.equals(user.username())));
    }

    public record LoginRequest(String username, String password) {
    }

    public record PasswordRequest(String currentPassword, String newPassword) {
    }
}
