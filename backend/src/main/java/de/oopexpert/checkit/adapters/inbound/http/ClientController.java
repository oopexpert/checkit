package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.application.ClientService;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Map;

@Injectable
public class ClientController {
    public static final String PATH = "/api/clients";
    private final ClientService clients;
    private final JsonSupport json;

    public ClientController(ClientService clients, JsonSupport json) {
        this.clients = clients;
        this.json = json;
    }

    public void list(Context context) {
        context.contentType("application/json; charset=utf-8")
                .result(json.write(Map.of("clients", clients.list())));
    }

    public void create(Context context) {
        clients.requireAdministrator();
        CreateClientRequest request = json.read(context, CreateClientRequest.class);
        ClientService.ClientView client = clients.create(request.name());
        context.status(201).header("Location", PATH + "/" + encodePathSegment(client.name()))
                .contentType("application/json; charset=utf-8")
                .result(json.write(client));
    }

    public void find(Context context) {
        context.contentType("application/json; charset=utf-8")
                .result(json.write(clients.find(context.pathParam("name"))));
    }

    public void rename(Context context) {
        clients.requireAdministrator();
        RenameClientRequest request = json.read(context, RenameClientRequest.class);
        ClientService.ClientView client = clients.rename(context.pathParam("name"), request.name(), request.version());
        context.contentType("application/json; charset=utf-8").result(json.write(client));
    }

    private static String encodePathSegment(String value) {
        return java.net.URLEncoder.encode(value, java.nio.charset.StandardCharsets.UTF_8).replace("+", "%20");
    }

    public record CreateClientRequest(String name) { }
    public record RenameClientRequest(String name, long version) { }
}
