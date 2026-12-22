package de.oopexpert.checkit.adapters.inbound.http.identity;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.problem.HttpProblemException;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.application.UserAdministrationService;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Map;

@Injectable
public class UserController {
    public static final String PATH = "/api/users";
    private final UserAdministrationService users;
    private final JsonSupport json;

    public UserController(UserAdministrationService users, JsonSupport json) {
        this.users = users;
        this.json = json;
    }

    public void list(Context context) {
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(Map.of("users", users.list())));
    }

    public void find(Context context) {
        try {
            var user = users.find(context.pathParam(PathParams.USERNAME));
            context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(
                    Map.of("username", user.username(), "passwordChangeRequired", user.passwordChangeRequired(), "self", user.self())));
        } catch (de.oopexpert.checkit.domain.shared.NotFoundException missing) {
            throw new HttpProblemException(404, ErrorCodes.USER_NOT_FOUND);
        }
    }

    public void resetPassword(Context context) {
        users.requireUserManager();
        try {
            PasswordResetRequest request = json.read(context, PasswordResetRequest.class);
            users.resetPassword(context.pathParam(PathParams.USERNAME), request.newInitialPassword());
            context.status(204);
        } catch (de.oopexpert.checkit.domain.shared.NotFoundException missing) {
            throw new HttpProblemException(404, ErrorCodes.USER_NOT_FOUND);
        }
    }

    public void delete(Context context) {
        users.requireUserManager();
        users.delete(context.pathParam(PathParams.USERNAME));
        context.status(204);
    }

    public void create(Context context) {
        users.requireUserManager();
        UserRequest request = json.read(context, UserRequest.class);
        var user = users.create(request.username(), request.initialPassword());
        context.status(201).header("Location", PATH + "/" + user.username())
                .contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("username", user.username(), "passwordChangeRequired", true)));
    }

    public record UserRequest(String username, String initialPassword) { }
    public record PasswordResetRequest(String newInitialPassword) { }
}
