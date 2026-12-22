package de.oopexpert.checkit.adapters.inbound.http.schema;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.application.CategoryService;
import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

@Injectable
public class CategoryController {
    public static final String PATH = "/api/clients/" + PathParams.CLIENT_SEGMENT + "/categories";
    private final ClientContextResolver contexts;
    private final CategoryService categories;
    private final JsonSupport json;

    public CategoryController(ClientContextResolver contexts, CategoryService categories, JsonSupport json) {
        this.contexts = contexts;
        this.categories = categories;
        this.json = json;
    }

    public void list(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("client", Map.of("name", client.name()),
                        "categories", categories.list(client))));
    }

    public void find(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        var category = categories.find(client, context.pathParam(PathParams.CATEGORY));
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(category));
    }

    public void rename(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        RenameCategoryRequest request = json.read(context, RenameCategoryRequest.class);
        var category = categories.rename(client, context.pathParam(PathParams.CATEGORY), request.name(), request.version());
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(category));
    }

    public void remove(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        categories.delete(client, context.pathParam(PathParams.CATEGORY));
        context.status(204);
    }

    public void create(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        CreateCategoryRequest request = json.read(context, CreateCategoryRequest.class);
        CategoryService.CategoryView category = categories.create(client, request.name());
        String encodedName = URLEncoder.encode(category.name(), StandardCharsets.UTF_8).replace("+", "%20");
        String encodedClient = URLEncoder.encode(context.pathParam(PathParams.CLIENT), StandardCharsets.UTF_8).replace("+", "%20");
        context.status(201).header("Location", "/api/clients/" + encodedClient + "/categories/" + encodedName)
                .contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(category));
    }

    public record CreateCategoryRequest(String name) { }
    public record RenameCategoryRequest(String name, long version) { }
}
