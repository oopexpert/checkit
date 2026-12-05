package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.application.AuthService;
import de.oopexpert.checkit.application.SessionContext;
import de.oopexpert.checkit.domain.AuthenticatedUser;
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
        String oldToken = cookies.session(context);
        if (oldToken != null) {
            try {
                if (!session.bind(oldToken)) expired = true;
                else {
                    try {
                        user = session.currentUser();
                    } catch (de.oopexpert.checkit.domain.PasswordChangeRequiredException required) {
                        user = new AuthenticatedUser(session.usernameForCurrentSession(), true, false);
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
        context.contentType("application/json; charset=utf-8").result(json.write(response));
    }

    public void login(Context context) {
        LoginRequest request;
        try {
            request = context.bodyAsClass(LoginRequest.class);
        } catch (RuntimeException error) {
            throw new HttpProblemException(400, "BAD_REQUEST");
        }
        if (request == null) throw new HttpProblemException(400, "BAD_REQUEST");
        if (request.username() == null || request.username().isBlank() || request.password() == null || request.password().isBlank()) {
            try {
                auth.login(request.username(), request.password());
            } catch (de.oopexpert.checkit.domain.ValidationException validation) {
                throw validation;
            }
        }
        AuthenticatedUser user;
        String previousToken = cookies.session(context);
        String csrfToken = csrf.token(context);
        String suppliedToken = context.header("X-CSRF-Token");
        if (suppliedToken == null || !java.security.MessageDigest.isEqual(csrfToken.getBytes(java.nio.charset.StandardCharsets.UTF_8),
                suppliedToken.getBytes(java.nio.charset.StandardCharsets.UTF_8))) throw new HttpProblemException(403, "CSRF_INVALID");
        auth.logout();
        try {
            if (previousToken != null) auth.revoke(previousToken);
            user = auth.login(request.username(), request.password());
        } catch (de.oopexpert.checkit.domain.ValidationException validation) {
            throw validation;
        } catch (de.oopexpert.checkit.domain.AuthenticationFailedException failure) {
            throw failure;
        } catch (RuntimeException failure) {
            throw new HttpProblemException(503, "SERVICE_UNAVAILABLE");
        }
        try {
            String token = auth.issueToken();
            cookies.setSession(context, token);
            String rotatedCsrfToken = csrf.rotateAndIssue(context, token);
            context.contentType("application/json; charset=utf-8")
                    .result(json.write(Map.of("user", userView(user), "csrfToken", rotatedCsrfToken)));
        } catch (RuntimeException failure) {
            throw new HttpProblemException(503, "SERVICE_UNAVAILABLE");
        } finally {
            auth.logout();
            if (context.statusCode() != 200) {
                cookies.clearSession(context);
                csrf.clear(context);
            }
        }
    }

    public void logout(Context context) {
        csrf.requireValid(context);
        auth.logout(cookies.session(context));
        cookies.clearSession(context);
        cookies.clearCsrf(context);
        String csrfToken = csrf.rotateAndIssue(context, null);
        context.contentType("application/json; charset=utf-8")
                .result(json.write(Map.of("csrfToken", csrfToken)));
    }

    public void changePassword(Context context) {
        csrf.requireValid(context);
        PasswordRequest request;
        try {
            request = context.bodyAsClass(PasswordRequest.class);
        } catch (RuntimeException error) {
            throw new HttpProblemException(400, "BAD_REQUEST");
        }
        if (request == null) throw new HttpProblemException(400, "BAD_REQUEST");
        auth.changePassword(request.currentPassword(), request.newPassword());
        context.status(204);
    }

    private static Map<String, Object> userView(AuthenticatedUser user) {
        return Map.of("username", user.username(), "passwordChangeRequired", user.passwordChangeRequired(),
                "permissions", Map.of("manageUsers", user.canManageUsers()));
    }

    public record LoginRequest(String username, String password) {
    }

    public record PasswordRequest(String currentPassword, String newPassword) {
    }
}
