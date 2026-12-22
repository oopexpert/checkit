package de.oopexpert.checkit.adapters.inbound.http.profile;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.application.QualityElementService;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Map;

@Injectable
public class QualityElementController {
    public static final String PATH = CheckProfileController.PATH + "/" + PathParams.PROFILE_SEGMENT + "/quality-elements";

    private final ClientContextResolver contexts;
    private final QualityElementService elements;
    private final JsonSupport json;

    public QualityElementController(ClientContextResolver contexts, QualityElementService elements, JsonSupport json) {
        this.contexts = contexts;
        this.elements = elements;
        this.json = json;
    }

    public void matrix(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        var result = elements.matrix(client, context.pathParam(PathParams.PROFILE));
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(Map.of("profile", Map.of("name", result.profileName()),
                        "qualityElementTypes", result.qualityElementTypes(), "categories", result.categories())));
    }

    public void create(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        long profileId = elements.resolveProfileId(client, context.pathParam(PathParams.PROFILE));
        CreateQualityElementRequest request = json.read(context, CreateQualityElementRequest.class);
        var created = elements.create(client, profileId, request.category(), request.checkElementType(),
                request.qualityElementType());
        context.status(201).contentType(JsonSupport.CONTENT_TYPE).result(json.write(Map.of(
                "category", created.category(), "checkElementType", created.checkElementType(),
                "qualityElementType", created.qualityElementType(), "createdAt", created.createdAt().toString(),
                "createdBy", created.createdBy())));
    }

    public void delete(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        long profileId = elements.resolveProfileId(client, context.pathParam(PathParams.PROFILE));
        elements.delete(client, profileId, context.pathParam(PathParams.CATEGORY), context.pathParam(PathParams.CHECK_ELEMENT_TYPE),
                context.pathParam(PathParams.QUALITY_ELEMENT_TYPE));
        context.status(204);
    }

    public record CreateQualityElementRequest(String category, String checkElementType, String qualityElementType) { }
}
