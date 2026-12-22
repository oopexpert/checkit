package de.oopexpert.checkit.adapters.inbound.http.client;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.application.AssociateAssignmentService;
import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.identity.Username;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Map;

@Injectable
public class AssociateAssignmentController {
    public static final String PATH = "/api/clients/" + PathParams.CLIENT_SEGMENT + "/associates";

    private final ClientContextResolver contexts;
    private final AssociateAssignmentService associates;
    private final JsonSupport json;

    public AssociateAssignmentController(ClientContextResolver contexts, AssociateAssignmentService associates,
            JsonSupport json) {
        this.contexts = contexts;
        this.associates = associates;
        this.json = json;
    }

    public void list(Context context) {
        ClientRef client = contexts.forAdministrator(context.pathParam(PathParams.CLIENT));
        var users = associates.list(client).stream().map(AssociateAssignmentController::usernameView).toList();
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("client", Map.of("name", client.name()), "associates", users)));
    }

    public void candidates(Context context) {
        ClientRef client = contexts.forAdministrator(context.pathParam(PathParams.CLIENT));
        var users = associates.candidates(client).stream().map(AssociateAssignmentController::usernameView).toList();
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(Map.of("users", users)));
    }

    public void assign(Context context) {
        ClientRef client = contexts.forAdministrator(context.pathParam(PathParams.CLIENT));
        AssignAssociateRequest request = json.read(context, AssignAssociateRequest.class);
        associates.assign(client, request.username());
        context.status(201).contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("username", Username.normalize(request.username()))));
    }

    public void revoke(Context context) {
        ClientRef client = contexts.forAdministrator(context.pathParam(PathParams.CLIENT));
        associates.revokeAssociate(client, context.pathParam(PathParams.USERNAME));
        context.status(204);
    }

    public record AssignAssociateRequest(String username) { }

    private static Map<String, String> usernameView(String username) { return Map.of("username", username); }
}
