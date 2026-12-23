package de.oopexpert.checkit.adapters.inbound.http.schema;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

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
    public static final String PATH = "/api/clients/" + PathParams.CLIENT_SEGMENT + "/categories/" + PathParams.CATEGORY_SEGMENT + "/check-element-types";

    private final ClientContextResolver contexts;
    private final CategoryTypeService categoryTypes;
    private final JsonSupport json;

    public CategoryTypeController(ClientContextResolver contexts, CategoryTypeService categoryTypes, JsonSupport json) {
        this.contexts = contexts;
        this.categoryTypes = categoryTypes;
        this.json = json;
    }

    public void list(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        var result = categoryTypes.list(client, context.pathParam(PathParams.CATEGORY));
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("client", Map.of("name", client.name()), "category", Map.of("name", result.categoryName()),
                        "checkElementTypes", result.items())));
    }

    public void create(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        CreateRequest request = json.read(context, CreateRequest.class);
        var created = categoryTypes.assign(client, context.pathParam(PathParams.CATEGORY), request.checkElementType(),
                JsonSupport.numberOrNaN(request.importance()), JsonSupport.numberOrNaN(request.level()));
        String encodedClient = encode(context.pathParam(PathParams.CLIENT));
        String encodedCategory = encode(context.pathParam(PathParams.CATEGORY));
        String encodedType = encode(created.name());
        context.status(201).header("Location", "/api/clients/" + encodedClient + "/categories/" + encodedCategory
                        + "/check-element-types/" + encodedType)
                .contentType(JsonSupport.CONTENT_TYPE).result(json.write(created));
    }

    public void change(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        ChangeRequest request = json.read(context, ChangeRequest.class);
        var changed = categoryTypes.change(client, context.pathParam(PathParams.CATEGORY), context.pathParam(PathParams.TYPE),
                JsonSupport.numberOrNaN(request.importance()), JsonSupport.numberOrNaN(request.level()), request.version());
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(changed));
    }

    public void remove(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        categoryTypes.remove(client, context.pathParam(PathParams.CATEGORY), context.pathParam(PathParams.TYPE));
        context.status(204);
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }

    public record CreateRequest(String checkElementType, JsonNode importance, JsonNode level) { }
    public record ChangeRequest(JsonNode importance, JsonNode level, long version) { }
}
