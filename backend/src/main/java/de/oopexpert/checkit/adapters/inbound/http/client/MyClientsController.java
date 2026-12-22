package de.oopexpert.checkit.adapters.inbound.http.client;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.application.MyClientsService;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Map;

@Injectable
public class MyClientsController {
    public static final String PATH = "/api/my/clients";
    private final MyClientsService clients;
    private final JsonSupport json;

    public MyClientsController(MyClientsService clients, JsonSupport json) {
        this.clients = clients;
        this.json = json;
    }

    public void list(Context context) {
        var result = clients.list().stream().map(client -> Map.of("name", client.name(), "role", client.role().name())).toList();
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("clients", result)));
    }

    public void find(Context context) {
        var client = clients.find(context.pathParam(PathParams.CLIENT));
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("name", client.name(), "role", client.role().name())));
    }
}
