package de.oopexpert.checkit.adapters.inbound.http;

import com.fasterxml.jackson.databind.JsonNode;
import de.oopexpert.checkit.application.CheckElementService;
import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.domain.FieldError;
import de.oopexpert.checkit.domain.ValidationException;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

@Injectable
public class CheckElementController {
    public static final String PATH = "/api/clients/{client}/units-under-test/{unit}/check-elements";

    private final ClientContextResolver contexts;
    private final CheckElementService checkElements;
    private final JsonSupport json;

    public CheckElementController(ClientContextResolver contexts, CheckElementService checkElements, JsonSupport json) {
        this.contexts = contexts;
        this.checkElements = checkElements;
        this.json = json;
    }

    public void list(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        var result = checkElements.list(client, context.pathParam("unit"));
        context.contentType("application/json; charset=utf-8")
                .result(json.write(Map.of("client", Map.of("name", client.name()),
                        "unitUnderTest", Map.of("name", result.unitName(), "category", Map.of("name", result.categoryName())),
                        "checkElements", result.items())));
    }

    public void create(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        CreateRequest request = json.read(context, CreateRequest.class);
        var created = checkElements.create(client, context.pathParam("unit"), request.checkElementType(),
                JsonSupport.numberOrNaN(request.maxValue()));
        String location = PATH.replace("{client}", encode(context.pathParam("client")))
                .replace("{unit}", encode(context.pathParam("unit"))) + "/" + encode(created.checkElementType());
        context.status(201).header("Location", location)
                .contentType("application/json; charset=utf-8").result(json.write(created));
    }

    public void changeMaxValue(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        ChangeMaxValueRequest request = json.read(context, ChangeMaxValueRequest.class);
        if (request.maxValue() == null) {
            throw new ValidationException(List.of(new FieldError("maxValue", "MAX_VALUE_REQUIRED")));
        }
        var changed = checkElements.changeMaxValue(client, context.pathParam("unit"), context.pathParam("type"),
                JsonSupport.numberOrNaN(request.maxValue()), request.version());
        context.contentType("application/json; charset=utf-8").result(json.write(changed));
    }

    public void remove(Context context) {
        var client = contexts.forManager(context.pathParam("client"));
        checkElements.remove(client, context.pathParam("unit"), context.pathParam("type"));
        context.status(204);
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }

    public record CreateRequest(String checkElementType, JsonNode maxValue) { }
    public record ChangeMaxValueRequest(JsonNode maxValue, long version) { }
}
