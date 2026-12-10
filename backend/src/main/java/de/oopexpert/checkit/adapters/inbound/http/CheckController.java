package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.application.CheckService;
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
    private final JsonSupport json;

    public CheckController(CheckService checks, JsonSupport json) {
        this.checks = checks;
        this.json = json;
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
