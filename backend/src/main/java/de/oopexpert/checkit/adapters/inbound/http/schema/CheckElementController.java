package de.oopexpert.checkit.adapters.inbound.http.schema;

import de.oopexpert.checkit.adapters.inbound.http.json.BoundedJsonRequest;
import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSetter;
import de.oopexpert.checkit.application.CheckElementService;
import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

@Injectable
public class CheckElementController {
    public static final String PATH = "/api/clients/" + PathParams.CLIENT_SEGMENT + "/units-under-test/" + PathParams.UNIT_SEGMENT + "/check-elements";

    private final ClientContextResolver contexts;
    private final CheckElementService checkElements;
    private final JsonSupport json;

    public CheckElementController(ClientContextResolver contexts, CheckElementService checkElements, JsonSupport json) {
        this.contexts = contexts;
        this.checkElements = checkElements;
        this.json = json;
    }

    public void list(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        var result = checkElements.list(client, context.pathParam(PathParams.UNIT));
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("client", Map.of("name", client.name()),
                        "unitUnderTest", Map.of("name", result.unitName(), "category", Map.of("name", result.categoryName())),
                        "checkElements", result.items())));
    }

    public void create(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        CreateRequest request = json.read(context, CreateRequest.class);
        var created = checkElements.create(client, context.pathParam(PathParams.UNIT), request.checkElementType(),
                request.defaultQuantity() == null ? null : request.defaultQuantity().value());
        String location = PATH.replace(PathParams.CLIENT_SEGMENT, encode(context.pathParam(PathParams.CLIENT)))
                .replace(PathParams.UNIT_SEGMENT, encode(context.pathParam(PathParams.UNIT))) + "/" + encode(created.checkElementType());
        context.status(201).header("Location", location)
                .contentType(JsonSupport.CONTENT_TYPE).result(json.write(created));
    }

    public void changeDefaultQuantity(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        ChangeDefaultQuantityRequest request = json.read(context, ChangeDefaultQuantityRequest.class);
        if (request.defaultQuantity() == null) {
            throw new ValidationException(List.of(new FieldError("defaultQuantity", ErrorCodes.DEFAULT_QUANTITY_REQUIRED)));
        }
        var changed = checkElements.changeDefaultQuantity(client, context.pathParam(PathParams.UNIT), context.pathParam(PathParams.TYPE),
                request.defaultQuantity().value(), request.version());
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(changed));
    }

    public void remove(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        checkElements.remove(client, context.pathParam(PathParams.UNIT), context.pathParam(PathParams.TYPE));
        context.status(204);
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }

    public static class CreateRequest implements BoundedJsonRequest {
        private String checkElementType;
        private DefaultQuantityInput defaultQuantity;
        private boolean invalidDefaultQuantitySeen;

        public CreateRequest() { }
        @JsonProperty("checkElementType") public String checkElementType() { return checkElementType; }
        @JsonProperty("defaultQuantity") public DefaultQuantityInput defaultQuantity() {
            return invalidDefaultQuantitySeen ? new DefaultQuantityInput(Double.NaN) : defaultQuantity;
        }
        @JsonProperty("checkElementType") public void setCheckElementType(String checkElementType) { this.checkElementType = checkElementType; }
        @JsonSetter("defaultQuantity") public void setDefaultQuantity(DefaultQuantityInput defaultQuantity) {
            invalidDefaultQuantitySeen |= isInvalid(defaultQuantity);
            this.defaultQuantity = defaultQuantity;
        }
    }

    public static class ChangeDefaultQuantityRequest implements BoundedJsonRequest {
        private DefaultQuantityInput defaultQuantity;
        private long version;
        private boolean invalidDefaultQuantitySeen;

        public ChangeDefaultQuantityRequest() { }
        @JsonProperty("defaultQuantity") public DefaultQuantityInput defaultQuantity() {
            return invalidDefaultQuantitySeen ? new DefaultQuantityInput(Double.NaN) : defaultQuantity;
        }
        @JsonProperty("version") public long version() { return version; }
        @JsonSetter("defaultQuantity") public void setDefaultQuantity(DefaultQuantityInput defaultQuantity) {
            invalidDefaultQuantitySeen |= isInvalid(defaultQuantity);
            this.defaultQuantity = defaultQuantity;
        }
        @JsonProperty("version") public void setVersion(long version) { this.version = version; }
    }

    private static boolean isInvalid(DefaultQuantityInput input) {
        return input != null && input.value() instanceof Double number && Double.isNaN(number);
    }
}
