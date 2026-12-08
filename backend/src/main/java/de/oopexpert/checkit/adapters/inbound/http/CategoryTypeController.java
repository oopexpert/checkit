package de.oopexpert.checkit.adapters.inbound.http;

import com.fasterxml.jackson.databind.JsonNode;
import de.oopexpert.checkit.application.CategoryTypeService;
import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

@Injectable
public class CategoryTypeController {
    public static final String PATH = "/api/clients/{client}/categories/{category}/check-element-types";

    private final ClientContextResolver contexts;
    private final CategoryTypeService categoryTypes;
    private final JsonSupport json;

    public CategoryTypeController(ClientContextResolver contexts, CategoryTypeService categoryTypes, JsonSupport json) {
        this.contexts = contexts;
        this.categoryTypes = categoryTypes;
        this.json = json;
    }

    public void list(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        var result = categoryTypes.list(client, context.pathParam("category"));
        context.contentType("application/json; charset=utf-8")
                .result(json.write(Map.of("client", Map.of("name", client.name()), "category", Map.of("name", result.categoryName()),
                        "checkElementTypes", result.items())));
    }

    public void create(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        CreateRequest request = json.read(context, CreateRequest.class);
        var created = categoryTypes.assign(client, context.pathParam("category"), request.checkElementType(),
                JsonSupport.numberOrNaN(request.importance()));
        String encodedClient = encode(context.pathParam("client"));
        String encodedCategory = encode(context.pathParam("category"));
        String encodedType = encode(created.name());
        context.status(201).header("Location", "/api/clients/" + encodedClient + "/categories/" + encodedCategory
                        + "/check-element-types/" + encodedType)
                .contentType("application/json; charset=utf-8").result(json.write(created));
    }

    public void changeImportance(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        ChangeImportanceRequest request = json.read(context, ChangeImportanceRequest.class);
        var changed = categoryTypes.changeImportance(client, context.pathParam("category"), context.pathParam("type"),
                JsonSupport.numberOrNaN(request.importance()), request.version());
        context.contentType("application/json; charset=utf-8").result(json.write(changed));
    }

    public void remove(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        categoryTypes.remove(client, context.pathParam("category"), context.pathParam("type"));
        context.status(204);
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }

    public record CreateRequest(String checkElementType, JsonNode importance) { }
    public record ChangeImportanceRequest(JsonNode importance, long version) { }
}
