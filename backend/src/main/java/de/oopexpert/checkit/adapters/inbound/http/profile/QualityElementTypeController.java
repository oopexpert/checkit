package de.oopexpert.checkit.adapters.inbound.http.profile;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.application.QualityElementTypeService;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Map;

@Injectable
public class QualityElementTypeController {
    public static final String PATH = CheckProfileController.PATH + "/" + PathParams.PROFILE_SEGMENT + "/quality-element-types";

    private final ClientContextResolver contexts;
    private final QualityElementTypeService types;
    private final JsonSupport json;

    public QualityElementTypeController(ClientContextResolver contexts, QualityElementTypeService types, JsonSupport json) {
        this.contexts = contexts;
        this.types = types;
        this.json = json;
    }

    public void list(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        var result = types.listWithProfile(client, context.pathParam(PathParams.PROFILE));
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("profile", Map.of("name", result.profileName()),
                        "qualityElementTypes", result.qualityElementTypes())));
    }

    public void create(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        long profileId = types.resolveProfileId(client, context.pathParam(PathParams.PROFILE));
        CreateQualityElementTypeRequest request = json.read(context, CreateQualityElementTypeRequest.class);
        context.status(201).contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(types.create(client, profileId, request.name())));
    }

    public void get(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        var result = types.get(client, context.pathParam(PathParams.PROFILE), context.pathParam(PathParams.QUALITY_ELEMENT_TYPE));
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(result));
    }

    public void rename(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        long profileId = types.resolveProfileId(client, context.pathParam(PathParams.PROFILE));
        RenameQualityElementTypeRequest request = json.read(context, RenameQualityElementTypeRequest.class);
        var result = types.rename(client, profileId, context.pathParam(PathParams.QUALITY_ELEMENT_TYPE),
                request.name(), request.version());
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(result));
    }

    public void delete(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        types.delete(client, context.pathParam(PathParams.PROFILE), context.pathParam(PathParams.QUALITY_ELEMENT_TYPE));
        context.status(204);
    }

    public record CreateQualityElementTypeRequest(String name) { }
    public record RenameQualityElementTypeRequest(String name, long version) { }
}
