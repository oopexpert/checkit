package de.oopexpert.checkit.adapters.inbound.http.client;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.application.ClientService;
import de.oopexpert.checkit.application.ClientDeletionService;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Map;

@Injectable
public class ClientController {
    public static final String PATH = "/api/clients";
    private final ClientService clients;
    private final ClientDeletionService deletions;
    private final JsonSupport json;

    public ClientController(ClientService clients, ClientDeletionService deletions, JsonSupport json) {
        this.clients = clients;
        this.deletions = deletions;
        this.json = json;
    }

    public void list(Context context) {
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("clients", clients.list())));
    }

    public void create(Context context) {
        clients.requireAdministrator();
        CreateClientRequest request = json.read(context, CreateClientRequest.class);
        ClientService.ClientView client = clients.create(request.name());
        context.status(201).header("Location", PATH + "/" + encodePathSegment(client.name()))
                .contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(client));
    }

    public void find(Context context) {
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(clients.findDetail(context.pathParam(PathParams.NAME))));
    }

    public void rename(Context context) {
        clients.requireAdministrator();
        RenameClientRequest request = json.read(context, RenameClientRequest.class);
        ClientService.ClientView client = clients.rename(context.pathParam(PathParams.NAME), request.name(), request.version());
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(client));
    }

    public void delete(Context context) {
        clients.requireAdministrator();
        deletions.delete(context.pathParam(PathParams.NAME));
        context.status(204);
    }

    private static String encodePathSegment(String value) {
        return java.net.URLEncoder.encode(value, java.nio.charset.StandardCharsets.UTF_8).replace("+", "%20");
    }

    public record CreateClientRequest(String name) { }
    public record RenameClientRequest(String name, long version) { }
}
