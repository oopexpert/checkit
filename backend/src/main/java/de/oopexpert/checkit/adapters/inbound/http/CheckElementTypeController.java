package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.application.CheckElementTypeService;
import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

@Injectable
public class CheckElementTypeController {
    public static final String PATH = "/api/clients/{client}/check-element-types";
    private final ClientContextResolver contexts;
    private final CheckElementTypeService types;
    private final JsonSupport json;
    public CheckElementTypeController(ClientContextResolver contexts, CheckElementTypeService types, JsonSupport json) {
        this.contexts = contexts; this.types = types; this.json = json;
    }
    public void list(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        context.contentType("application/json; charset=utf-8").result(json.write(Map.of("client", Map.of("name", client.name()), "checkElementTypes", types.list(client))));
    }
    public void create(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        CreateRequest request = json.read(context, CreateRequest.class);
        var created = types.create(client, request.name(), request.unit());
        String encodedClient = URLEncoder.encode(context.pathParam("client"), StandardCharsets.UTF_8).replace("+", "%20");
        String encodedName = URLEncoder.encode(created.name(), StandardCharsets.UTF_8).replace("+", "%20");
        context.status(201).header("Location", "/api/clients/" + encodedClient + "/check-element-types/" + encodedName)
                .contentType("application/json; charset=utf-8").result(json.write(created));
    }
    public void find(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        context.contentType("application/json; charset=utf-8").result(json.write(types.find(client, context.pathParam("type"))));
    }
    public void update(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        UpdateRequest request = json.read(context, UpdateRequest.class);
        context.contentType("application/json; charset=utf-8")
                .result(json.write(types.update(client, context.pathParam("type"), request.name(), request.unit(), request.version())));
    }
    public void remove(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        types.delete(client, context.pathParam("type"));
        context.status(204);
    }
    public record CreateRequest(String name, String unit) { }
    public record UpdateRequest(String name, String unit, long version) { }
}
