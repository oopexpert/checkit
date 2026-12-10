package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.application.CheckService;
import de.oopexpert.checkit.application.CheckStructureService;
import de.oopexpert.checkit.domain.Check;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Injectable
public class CheckController {
    public static final String PATH = "/api/clients/{client}/checks";
    private final CheckService checks;
    private final CheckStructureService structure;
    private final JsonSupport json;

    public CheckController(CheckService checks, CheckStructureService structure, JsonSupport json) {
        this.checks = checks;
        this.structure = structure;
        this.json = json;
    }

    public void get(Context context) {
        ClientRef client = checks.authorizeMember(context.pathParam("client"));
        CheckStructureService.View view = structure.get(client, context.pathParam("check"));
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("check", view.check().id().toString());
        response.put("profile", view.check().profile());
        response.put("releaseNumber", view.check().releaseNumber());
        response.put("createdAt", view.check().createdAt().toString());
        if (view.createdBy() != null) response.put("createdBy", view.createdBy());
        response.put("state", view.check().state().name());
        response.put("units", view.structure().units().stream().map(unit -> Map.of(
                "name", unit.name(), "category", unit.category(), "items", unit.items().stream().map(item -> {
                    Map<String, Object> itemView = new LinkedHashMap<>();
                    itemView.put("checkElementType", item.checkElementType());
                    itemView.put("unit", item.unit());
                    itemView.put("defaultQuantity", item.defaultQuantity());
                    itemView.put("quantity", null);
                    itemView.put("reason", null);
                    itemView.put("ratings", item.qualityElementTypes().stream().map(quality -> {
                        Map<String, Object> rating = new LinkedHashMap<>();
                        rating.put("qualityElementType", quality);
                        rating.put("value", null);
                        rating.put("state", "MISSING");
                        return rating;
                    }).toList());
                    return itemView;
                }).toList())).toList());
        response.put("summary", Map.of("total", view.totalRatings(), "rated", 0, "missing", view.totalRatings(),
                "reasonedItems", 0, "zeroQuantityItems", 0));
        response.put("counts", Map.of("units", view.totalUnits(), "items", view.totalItems(), "ratings", view.totalRatings()));
        context.contentType("application/json; charset=utf-8").result(json.write(response));
    }

    public void create(Context context) {
        ClientRef client = checks.authorizeMember(context.pathParam("client"));
        String checkId = context.pathParam("check");
        checks.parseCheckId(checkId);
        CreateRequest request = json.read(context, CreateRequest.class);
        CheckService.CreateResult result = checks.create(client, checkId, request.profile());
        int status = result.created() ? 201 : 200;
        context.status(status).contentType("application/json; charset=utf-8")
                .result(json.write(response(result.check(), true)));
    }

    public void list(Context context) {
        ClientRef client = checks.authorizeMember(context.pathParam("client"));
        List<Map<String, Object>> result = checks.list(client).stream()
                .map(check -> response(check, client.role() == de.oopexpert.checkit.domain.ClientRole.MANAGER))
                .toList();
        context.contentType("application/json; charset=utf-8").result(json.write(new ListResponse(result)));
    }

    private static Map<String, Object> response(Check check, boolean includeCreator) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("check", check.id().toString());
        response.put("profile", check.profile());
        response.put("releaseNumber", check.releaseNumber());
        response.put("createdAt", check.createdAt().toString());
        if (includeCreator) response.put("createdBy", check.createdBy());
        response.put("state", check.state().name());
        return response;
    }

    public record CreateRequest(String profile) { }
    public record ListResponse(List<Map<String, Object>> checks) {
        public ListResponse { checks = List.copyOf(checks); }
    }
}
