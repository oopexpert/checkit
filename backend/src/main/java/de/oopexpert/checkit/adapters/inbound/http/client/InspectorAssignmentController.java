package de.oopexpert.checkit.adapters.inbound.http.client;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.application.InspectorAssignmentService;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.identity.Username;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Map;

@Injectable
public class InspectorAssignmentController {
    public static final String PATH = "/api/clients/" + PathParams.CLIENT_SEGMENT + "/inspectors";
    private final ClientContextResolver contexts;
    private final InspectorAssignmentService inspectors;
    private final JsonSupport json;

    public InspectorAssignmentController(ClientContextResolver contexts, InspectorAssignmentService inspectors,
            JsonSupport json) {
        this.contexts = contexts;
        this.inspectors = inspectors;
        this.json = json;
    }

    public void list(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        var users = inspectors.list(client).stream()
                .map(user -> Map.of("username", user.username(), "role", user.role().name(), "manager", user.manager())).toList();
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("client", Map.of("name", client.name()), "inspectors", users)));
    }

    public void candidates(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        var users = inspectors.candidates(client).stream().map(username -> Map.of("username", username)).toList();
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(Map.of("users", users)));
    }

    public void assign(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        AssignInspectorRequest request = json.read(context, AssignInspectorRequest.class);
        inspectors.assign(client, request.username());
        context.status(201).contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("username", Username.normalize(request.username()))));
    }

    public void revoke(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        inspectors.revokeInspector(client, context.pathParam(PathParams.USERNAME));
        context.status(204);
    }

    public record AssignInspectorRequest(String username) { }
}
