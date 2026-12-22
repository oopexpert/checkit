package de.oopexpert.checkit.adapters.inbound.http.profile;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.application.CheckProfileService;
import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

@Injectable
public class CheckProfileController {
    public static final String PATH = "/api/clients/" + PathParams.CLIENT_SEGMENT + "/profiles";
    private final ClientContextResolver contexts;
    private final CheckProfileService profiles;
    private final JsonSupport json;

    public CheckProfileController(ClientContextResolver contexts, CheckProfileService profiles, JsonSupport json) {
        this.contexts = contexts;
        this.profiles = profiles;
        this.json = json;
    }

    public void list(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("client", Map.of("name", client.name()), "profiles", profiles.list(client))));
    }

    public void get(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        var profile = profiles.get(client, context.pathParam(PathParams.PROFILE));
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("name", profile.name(), "version", profile.version(),
                        "client", Map.of("name", profile.clientName()))));
    }

    public void rename(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        RenameCheckProfileRequest request = json.read(context, RenameCheckProfileRequest.class);
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(profiles.rename(client, context.pathParam(PathParams.PROFILE), request.name(), request.version())));
    }

    public void delete(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        profiles.delete(client, context.pathParam(PathParams.PROFILE));
        context.status(204).result("");
    }

    public void create(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        CreateCheckProfileRequest request = json.read(context, CreateCheckProfileRequest.class);
        var profile = profiles.create(client, request.name());
        String encodedName = URLEncoder.encode(profile.name(), StandardCharsets.UTF_8).replace("+", "%20");
        String encodedClient = URLEncoder.encode(context.pathParam(PathParams.CLIENT), StandardCharsets.UTF_8).replace("+", "%20");
        context.status(201).header("Location", "/api/clients/" + encodedClient + "/profiles/" + encodedName)
                .contentType(JsonSupport.CONTENT_TYPE).result(json.write(profile));
    }

    public record CreateCheckProfileRequest(String name) { }
    public record RenameCheckProfileRequest(String name, long version) { }
}
