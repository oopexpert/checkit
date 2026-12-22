package de.oopexpert.checkit.adapters.inbound.http.schema;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.application.UnitUnderTestService;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

@Injectable
public class UnitUnderTestController {
    public static final String PATH = "/api/clients/" + PathParams.CLIENT_SEGMENT + "/units-under-test";
    public static final String ITEM_PATH = PATH + "/" + PathParams.UNIT_SEGMENT;
    private final ClientContextResolver contexts;
    private final UnitUnderTestService units;
    private final JsonSupport json;
    public UnitUnderTestController(ClientContextResolver contexts, UnitUnderTestService units, JsonSupport json) {
        this.contexts = contexts; this.units = units; this.json = json;
    }
    public void list(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("client", Map.of("name", client.name()), "unitsUnderTest", units.list(client))));
    }
    public void create(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        CreateRequest request = json.read(context, CreateRequest.class);
        var created = units.create(client, request.name(), request.category());
        String encodedClient = URLEncoder.encode(context.pathParam(PathParams.CLIENT), StandardCharsets.UTF_8).replace("+", "%20");
        String encodedName = URLEncoder.encode(created.name(), StandardCharsets.UTF_8).replace("+", "%20");
        context.status(201).header("Location", "/api/clients/" + encodedClient + "/units-under-test/" + encodedName)
                .contentType(JsonSupport.CONTENT_TYPE).result(json.write(created));
    }
    public void find(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(units.find(client, context.pathParam(PathParams.UNIT))));
    }
    public void rename(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        RenameRequest request = json.read(context, RenameRequest.class);
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(units.rename(client, context.pathParam(PathParams.UNIT), request.name(), request.version())));
    }
    public void remove(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        units.delete(client, context.pathParam(PathParams.UNIT));
        context.status(204);
    }
    public record CreateRequest(String name, String category) { }
    public record RenameRequest(String name, long version) { }
}
