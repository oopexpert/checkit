package de.oopexpert.checkit.adapters.inbound.http.check;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.application.CheckService;
import de.oopexpert.checkit.application.CheckEntryService;
import de.oopexpert.checkit.application.CheckLifecycleService;
import de.oopexpert.checkit.domain.check.Check;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Injectable
public class CheckController {
    public static final String PATH = "/api/clients/" + PathParams.CLIENT_SEGMENT + "/checks";
    private final CheckService checks;
    private final CheckEntryService entries;
    private final CheckLifecycleService lifecycle;
    private final JsonSupport json;

    public CheckController(CheckService checks, CheckEntryService entries, CheckLifecycleService lifecycle, JsonSupport json) {
        this.checks = checks;
        this.entries = entries;
        this.lifecycle = lifecycle;
        this.json = json;
    }

    public void get(Context context) {
        CheckEntryService.View view = entries.get(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK));
        respond(context, view);
    }

    public void complete(Context context) {
        CheckEntryService.View view = lifecycle.complete(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK));
        context.status(200);
        respond(context, view);
    }

    public void reopen(Context context) {
        CheckEntryService.View view = lifecycle.reopen(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK));
        context.status(200);
        respond(context, view);
    }

    public void delete(Context context) {
        lifecycle.delete(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK));
        context.status(204);
    }

    private void respond(Context context, CheckEntryService.View view) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("check", view.check().id().toString());
        response.put("profile", view.check().profile());
        response.put("releaseNumber", view.check().releaseNumber());
        response.put("createdAt", view.check().createdAt().toString());
        if (view.role() == de.oopexpert.checkit.domain.client.ClientRole.MANAGER) response.put("createdBy", view.check().createdBy());
        response.put("state", view.check().state().name());
        if (view.check().completedAt() != null) response.put("completedAt", view.check().completedAt().toString());
        response.put("units", view.units().stream().map(unit -> {
            Map<String, Object> unitView = new LinkedHashMap<>();
            unitView.put("name", unit.name()); unitView.put("category", unit.category()); unitView.put("reason", unit.reason());
            unitView.put("items", unit.items().stream().map(item -> {
                    Map<String, Object> itemView = new LinkedHashMap<>();
                    itemView.put("checkElementType", item.checkElementType()); itemView.put("unit", item.unit());
                    itemView.put("defaultQuantity", item.defaultQuantity()); itemView.put("quantity", item.quantity());
                    itemView.put("reason", item.reason());
                    itemView.put("ratings", item.ratings().stream().map(rating -> {
                        Map<String, Object> ratingView = new LinkedHashMap<>();
                        ratingView.put("qualityElementType", rating.qualityElementType()); ratingView.put("value", rating.value());
                        ratingView.put("state", rating.state()); ratingView.put("reason", rating.reason());
                        ratingView.put("reasonLevel", rating.reasonLevel()); ratingView.put("comment", rating.comment());
                        return ratingView;
                    }).toList());
                    return itemView;
                }).toList());
            return unitView;
        }).toList());
        response.put("summary", Map.of("total", view.summary().total(), "rated", view.summary().rated(), "recorded", view.summary().recorded(), "missing", view.summary().missing(),
                "reasonedItems", view.summary().reasonedItems(),
                "notRatedRatings", view.summary().notRatedRatings(), "excludedUnits", view.summary().excludedUnits(),
                "excludedUnitNames", view.summary().excludedUnitNames(),
                "missingRatings", view.summary().missingRatings().stream().map(missing -> Map.of("unit", missing.unit(),
                        "checkElementType", missing.checkElementType(), "qualityElementType", missing.qualityElementType())).toList()));
        response.put("counts", Map.of("units", view.units().size(), "items", view.units().stream().mapToInt(unit -> unit.items().size()).sum(),
                "ratings", view.summary().total()));
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(response));
    }

    public void putQuantity(Context context) {
        entries.authorizeWrite(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK));
        QuantityRequest request = json.read(context, QuantityRequest.class);
        var result = entries.setQuantity(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK), context.pathParam(PathParams.UNIT),
                context.pathParam(PathParams.ITEM), JsonSupport.numberOrNaN(request.quantity()));
        context.status(200).contentType(JsonSupport.CONTENT_TYPE).result(json.write(Map.of("item", itemResponse(result))));
    }

    public void putRating(Context context) {
        entries.authorizeWrite(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK));
        RatingRequest request = json.read(context, RatingRequest.class);
        var result = entries.setRating(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK), context.pathParam(PathParams.UNIT),
                context.pathParam(PathParams.ITEM), context.pathParam(PathParams.QUALITY), JsonSupport.numberOrNaN(request.value()));
        context.status(200).contentType(JsonSupport.CONTENT_TYPE).result(json.write(Map.of("item", itemResponse(result))));
    }

    /** Deprecated alias of {@link #putRatingNote}; kept for stale browser windows and locally stored legacy drafts. */
    public void putRatingReason(Context context) {
        entries.authorizeWrite(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK));
        ReasonRequest request = json.read(context, ReasonRequest.class);
        var result = entries.setRatingReason(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK), context.pathParam(PathParams.UNIT),
                context.pathParam(PathParams.ITEM), context.pathParam(PathParams.QUALITY), request.reason());
        context.status(200).contentType(JsonSupport.CONTENT_TYPE).result(json.write(Map.of("item", itemResponse(result))));
    }

    public void putRatingNote(Context context) {
        entries.authorizeWrite(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK));
        NoteRequest request = json.read(context, NoteRequest.class);
        if (request.notRated() == null || !request.notRated().isBoolean()) {
            throw new ValidationException(List.of(new FieldError("notRated", ErrorCodes.NOT_RATED_REQUIRED)));
        }
        var result = entries.setRatingNote(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK), context.pathParam(PathParams.UNIT),
                context.pathParam(PathParams.ITEM), context.pathParam(PathParams.QUALITY), request.notRated().booleanValue(), request.comment());
        context.status(200).contentType(JsonSupport.CONTENT_TYPE).result(json.write(Map.of("item", itemResponse(result))));
    }

    public void putReason(Context context) {
        entries.authorizeWrite(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK));
        ReasonRequest request = json.read(context, ReasonRequest.class);
        var result = entries.setReason(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK), context.pathParam(PathParams.UNIT),
                context.pathParam(PathParams.ITEM), request.reason());
        context.status(200).contentType(JsonSupport.CONTENT_TYPE).result(json.write(Map.of("item", itemResponse(result))));
    }

    public void putUnitReason(Context context) {
        entries.authorizeWrite(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK));
        ReasonRequest request = json.read(context, ReasonRequest.class);
        var result = entries.setUnitReason(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK), context.pathParam(PathParams.UNIT),
                request.reason());
        context.status(200).contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("unit", unitResponse(result))));
    }

    public void putRatings(Context context) {
        entries.authorizeWrite(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK));
        RatingsRequest request = json.read(context, RatingsRequest.class);
        if (request.values() == null || !request.values().isObject()) {
            throw new de.oopexpert.checkit.domain.shared.ValidationException(List.of(
                    new de.oopexpert.checkit.domain.shared.FieldError("values", ErrorCodes.VALUE_NOT_A_NUMBER)));
        }
        Map<String, Number> values = new LinkedHashMap<>();
        request.values().fields().forEachRemaining(field -> values.put(field.getKey(), JsonSupport.numberOrNaN(field.getValue())));
        var result = entries.setRatings(context.pathParam(PathParams.CLIENT), context.pathParam(PathParams.CHECK), context.pathParam(PathParams.UNIT),
                context.pathParam(PathParams.ITEM), values);
        context.status(200).contentType(JsonSupport.CONTENT_TYPE).result(json.write(Map.of("item", itemResponse(result))));
    }

    private static Map<String, Object> itemResponse(CheckEntryService.ItemView item) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("checkElementType", item.checkElementType()); response.put("unit", item.unit());
        response.put("defaultQuantity", item.defaultQuantity()); response.put("quantity", item.quantity()); response.put("reason", item.reason());
        response.put("ratings", item.ratings().stream().map(rating -> {
            Map<String, Object> value = new LinkedHashMap<>(); value.put("qualityElementType", rating.qualityElementType());
            value.put("value", rating.value()); value.put("state", rating.state()); value.put("reason", rating.reason());
            value.put("reasonLevel", rating.reasonLevel()); value.put("comment", rating.comment()); return value;
        }).toList());
        return response;
    }

    private static Map<String, Object> unitResponse(CheckEntryService.UnitView unit) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("name", unit.name()); response.put("category", unit.category()); response.put("reason", unit.reason());
        response.put("items", unit.items().stream().map(CheckController::itemResponse).toList());
        return response;
    }

    public void create(Context context) {
        ClientRef client = checks.authorizeInspector(context.pathParam(PathParams.CLIENT));
        String checkId = context.pathParam(PathParams.CHECK);
        checks.parseCheckId(checkId);
        CreateRequest request = json.read(context, CreateRequest.class);
        CheckService.CreateResult result = checks.create(client, checkId, request.profile());
        int status = result.created() ? 201 : 200;
        context.status(status).contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(response(result.check(), true)));
    }

    public void list(Context context) {
        ClientRef client = checks.authorizeInspector(context.pathParam(PathParams.CLIENT));
        List<Map<String, Object>> result = checks.list(client).stream()
                .map(check -> response(check, client.role() == de.oopexpert.checkit.domain.client.ClientRole.MANAGER))
                .toList();
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(new ListResponse(result)));
    }

    private static Map<String, Object> response(Check check, boolean includeCreator) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("check", check.id().toString());
        response.put("profile", check.profile());
        response.put("releaseNumber", check.releaseNumber());
        response.put("createdAt", check.createdAt().toString());
        if (includeCreator) response.put("createdBy", check.createdBy());
        response.put("state", check.state().name());
        if (check.completedAt() != null) response.put("completedAt", check.completedAt().toString());
        return response;
    }

    public record CreateRequest(String profile) { }
    public record QuantityRequest(com.fasterxml.jackson.databind.JsonNode quantity) { }
    public record RatingRequest(com.fasterxml.jackson.databind.JsonNode value) { }
    public record ReasonRequest(String reason) { }
    public record NoteRequest(com.fasterxml.jackson.databind.JsonNode notRated, String comment) { }
    public record RatingsRequest(com.fasterxml.jackson.databind.JsonNode values) { }
    public record ListResponse(List<Map<String, Object>> checks) {
        public ListResponse { checks = List.copyOf(checks); }
    }
}
