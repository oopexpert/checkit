package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.application.UnitUnderTestService;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

@Injectable
public class UnitUnderTestController {
    public static final String PATH = "/api/clients/{client}/units-under-test";
    public static final String ITEM_PATH = PATH + "/{unit}";
    private final ClientContextResolver contexts;
    private final UnitUnderTestService units;
    private final JsonSupport json;
    public UnitUnderTestController(ClientContextResolver contexts, UnitUnderTestService units, JsonSupport json) {
        this.contexts = contexts; this.units = units; this.json = json;
    }
    public void list(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        context.contentType("application/json; charset=utf-8")
                .result(json.write(Map.of("client", Map.of("name", client.name()), "unitsUnderTest", units.list(client))));
    }
    public void create(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        CreateRequest request = json.read(context, CreateRequest.class);
        var created = units.create(client, request.name(), request.category());
        String encodedClient = URLEncoder.encode(context.pathParam("client"), StandardCharsets.UTF_8).replace("+", "%20");
        String encodedName = URLEncoder.encode(created.name(), StandardCharsets.UTF_8).replace("+", "%20");
        context.status(201).header("Location", "/api/clients/" + encodedClient + "/units-under-test/" + encodedName)
                .contentType("application/json; charset=utf-8").result(json.write(created));
    }
    public void find(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        context.contentType("application/json; charset=utf-8")
                .result(json.write(units.find(client, context.pathParam("unit"))));
    }
    public void rename(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        RenameRequest request = json.read(context, RenameRequest.class);
        context.contentType("application/json; charset=utf-8")
                .result(json.write(units.rename(client, context.pathParam("unit"), request.name(), request.version())));
    }
    public void remove(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        units.delete(client, context.pathParam("unit"));
        context.status(204);
    }
    public record CreateRequest(String name, String category) { }
    public record RenameRequest(String name, long version) { }
}
