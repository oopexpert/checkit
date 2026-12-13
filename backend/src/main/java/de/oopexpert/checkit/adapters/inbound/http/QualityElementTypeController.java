package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.application.QualityElementTypeService;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Map;

@Injectable
public class QualityElementTypeController {
    public static final String PATH = CheckProfileController.PATH + "/{profile}/quality-element-types";

    private final ClientContextResolver contexts;
    private final QualityElementTypeService types;
    private final JsonSupport json;

    public QualityElementTypeController(ClientContextResolver contexts, QualityElementTypeService types, JsonSupport json) {
        this.contexts = contexts;
        this.types = types;
        this.json = json;
    }

    public void list(Context context) {
        ClientRef client = contexts.forManager(context.pathParam("client"));
        var result = types.listWithProfile(client, context.pathParam("profile"));
        context.contentType("application/json; charset=utf-8")
                .result(json.write(Map.of("profile", Map.of("name", result.profileName()),
                        "qualityElementTypes", result.qualityElementTypes())));
    }

    public void create(Context context) {
        ClientRef client = contexts.forManager(context.pathParam("client"));
        long profileId = types.resolveProfileId(client, context.pathParam("profile"));
        CreateQualityElementTypeRequest request = json.read(context, CreateQualityElementTypeRequest.class);
        context.status(201).contentType("application/json; charset=utf-8")
                .result(json.write(types.create(client, profileId, request.name())));
    }

    public void get(Context context) {
        ClientRef client = contexts.forManager(context.pathParam("client"));
        var result = types.get(client, context.pathParam("profile"), context.pathParam("qualityElementType"));
        context.contentType("application/json; charset=utf-8").result(json.write(result));
    }

    public void rename(Context context) {
        ClientRef client = contexts.forManager(context.pathParam("client"));
        long profileId = types.resolveProfileId(client, context.pathParam("profile"));
        RenameQualityElementTypeRequest request = json.read(context, RenameQualityElementTypeRequest.class);
        var result = types.rename(client, profileId, context.pathParam("qualityElementType"),
                request.name(), request.version());
        context.contentType("application/json; charset=utf-8").result(json.write(result));
    }

    public void delete(Context context) {
        ClientRef client = contexts.forManager(context.pathParam("client"));
        types.delete(client, context.pathParam("profile"), context.pathParam("qualityElementType"));
        context.status(204);
    }

    public record CreateQualityElementTypeRequest(String name) { }
    public record RenameQualityElementTypeRequest(String name, long version) { }
}
