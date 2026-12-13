package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.application.ManagerAssignmentService;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Map;

@Injectable
public class ManagerAssignmentController {
    public static final String PATH = "/api/clients/{client}/managers";
    private final ClientContextResolver contexts;
    private final ManagerAssignmentService managers;
    private final JsonSupport json;

    public ManagerAssignmentController(ClientContextResolver contexts, ManagerAssignmentService managers,
            JsonSupport json) {
        this.contexts = contexts;
        this.managers = managers;
        this.json = json;
    }

    public void list(Context context) {
        ClientRef client = contexts.forAdministrator(context.pathParam("client"));
        var users = managers.list(client).stream().map(ManagerAssignmentController::usernameView).toList();
        context.contentType("application/json; charset=utf-8")
                .result(json.write(Map.of("client", Map.of("name", client.name()), "managers", users)));
    }

    public void candidates(Context context) {
        ClientRef client = contexts.forAdministrator(context.pathParam("client"));
        var users = managers.candidates(client).stream().map(ManagerAssignmentController::usernameView).toList();
        context.contentType("application/json; charset=utf-8").result(json.write(Map.of("users", users)));
    }

    public void assign(Context context) {
        ClientRef client = contexts.forAdministrator(context.pathParam("client"));
        AssignManagerRequest request = json.read(context, AssignManagerRequest.class);
        managers.assign(client, request.username());
        context.status(201).contentType("application/json; charset=utf-8")
                .result(json.write(Map.of("username",
                        de.oopexpert.checkit.domain.identity.Username.normalize(request.username()))));
    }

    public void revoke(Context context) {
        ClientRef client = contexts.forAdministrator(context.pathParam("client"));
        managers.revokeManager(client, context.pathParam("username"));
        context.status(204);
    }

    public record AssignManagerRequest(String username) { }

    private static Map<String, String> usernameView(String username) {
        return Map.of("username", username);
    }
}
