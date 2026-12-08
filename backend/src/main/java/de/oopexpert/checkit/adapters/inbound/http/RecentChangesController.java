package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.application.RecentChangesService;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.LinkedHashMap;
import java.util.Map;

@Injectable
public class RecentChangesController {
    public static final String PATH = "/api/my/recent-changes";
    private final RecentChangesService recentChanges;
    private final JsonSupport json;

    public RecentChangesController(RecentChangesService recentChanges, JsonSupport json) {
        this.recentChanges = recentChanges;
        this.json = json;
    }

    public void list(Context context) {
        var items = recentChanges.list().stream().map(item -> {
            Map<String, Object> response = new LinkedHashMap<>();
            response.put("kind", item.kind());
            response.put("name", item.name());
            response.put("clientName", item.clientName());
            response.put("updatedAt", item.updatedAt().toString());
            response.put("updatedBy", item.updatedBy());
            return response;
        }).toList();
        context.contentType("application/json; charset=utf-8")
                .result(json.write(Map.of("items", items)));
    }
}
