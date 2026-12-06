package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.application.UserAdministrationService;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Map;

@Injectable
public class UserController {
    public static final String PATH = "/api/users";
    private final UserAdministrationService users;
    private final JsonSupport json;
    private final CsrfProtection csrf;

    public UserController(UserAdministrationService users, JsonSupport json, CsrfProtection csrf) {
        this.users = users;
        this.json = json;
        this.csrf = csrf;
    }

    public void list(Context context) {
        context.contentType("application/json; charset=utf-8").result(json.write(Map.of("users", users.list())));
    }

    public void find(Context context) {
        try {
            var user = users.find(context.pathParam("username"));
            context.contentType("application/json; charset=utf-8").result(json.write(
                    Map.of("username", user.username(), "passwordChangeRequired", user.passwordChangeRequired(), "self", user.self())));
        } catch (de.oopexpert.checkit.domain.NotFoundException missing) {
            throw new HttpProblemException(404, "USER_NOT_FOUND");
        }
    }

    public void resetPassword(Context context) {
        users.requireUserManager();
        csrf.requireValid(context);
        PasswordResetRequest request;
        try { request = context.bodyAsClass(PasswordResetRequest.class); }
        catch (RuntimeException error) { throw new HttpProblemException(400, "BAD_REQUEST"); }
        if (request == null) throw new HttpProblemException(400, "BAD_REQUEST");
        try {
            users.resetPassword(context.pathParam("username"), request.newInitialPassword());
            context.status(204);
        } catch (de.oopexpert.checkit.domain.NotFoundException missing) {
            throw new HttpProblemException(404, "USER_NOT_FOUND");
        }
    }

    public void delete(Context context) {
        users.requireUserManager();
        csrf.requireValid(context);
        users.delete(context.pathParam("username"));
        context.status(204);
    }

    public void create(Context context) {
        users.requireUserManager();
        csrf.requireValid(context);
        UserRequest request;
        try { request = context.bodyAsClass(UserRequest.class); }
        catch (RuntimeException error) { throw new HttpProblemException(400, "BAD_REQUEST"); }
        if (request == null) throw new HttpProblemException(400, "BAD_REQUEST");
        var user = users.create(request.username(), request.initialPassword());
        context.status(201).header("Location", PATH + "/" + user.username())
                .contentType("application/json; charset=utf-8")
                .result(json.write(Map.of("username", user.username(), "passwordChangeRequired", true)));
    }

    public record UserRequest(String username, String initialPassword) { }
    public record PasswordResetRequest(String newInitialPassword) { }
}
