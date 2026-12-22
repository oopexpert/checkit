package de.oopexpert.checkit.adapters.inbound.http.schema;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.application.CheckElementTypeService;
import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

@Injectable
public class CheckElementTypeController {
    public static final String PATH = "/api/clients/" + PathParams.CLIENT_SEGMENT + "/check-element-types";
    private final ClientContextResolver contexts;
    private final CheckElementTypeService types;
    private final JsonSupport json;
    public CheckElementTypeController(ClientContextResolver contexts, CheckElementTypeService types, JsonSupport json) {
        this.contexts = contexts; this.types = types; this.json = json;
    }
    public void list(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(Map.of("client", Map.of("name", client.name()), "checkElementTypes", types.list(client))));
    }
    public void create(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        CreateRequest request = json.read(context, CreateRequest.class);
        var created = types.create(client, request.name(), request.unit());
        String encodedClient = URLEncoder.encode(context.pathParam(PathParams.CLIENT), StandardCharsets.UTF_8).replace("+", "%20");
        String encodedName = URLEncoder.encode(created.name(), StandardCharsets.UTF_8).replace("+", "%20");
        context.status(201).header("Location", "/api/clients/" + encodedClient + "/check-element-types/" + encodedName)
                .contentType(JsonSupport.CONTENT_TYPE).result(json.write(created));
    }
    public void find(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(types.find(client, context.pathParam(PathParams.TYPE))));
    }
    public void update(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        UpdateRequest request = json.read(context, UpdateRequest.class);
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(types.update(client, context.pathParam(PathParams.TYPE), request.name(), request.unit(), request.version())));
    }
    public void remove(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        types.delete(client, context.pathParam(PathParams.TYPE));
        context.status(204);
    }
    public record CreateRequest(String name, String unit) { }
    public record UpdateRequest(String name, String unit, long version) { }
}
