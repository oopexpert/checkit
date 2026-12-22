package de.oopexpert.checkit.adapters.inbound.http.profile;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.application.RequiredRatingsService;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;

@Injectable
public class RequiredRatingsController {
    public static final String PATH = CheckProfileController.PATH + "/" + PathParams.PROFILE_SEGMENT + "/required-ratings";

    private final ClientContextResolver contexts;
    private final RequiredRatingsService ratings;
    private final JsonSupport json;

    public RequiredRatingsController(ClientContextResolver contexts, RequiredRatingsService ratings, JsonSupport json) {
        this.contexts = contexts;
        this.ratings = ratings;
        this.json = json;
    }

    public void get(Context context) {
        var client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        var result = ratings.calculate(client, context.pathParam(PathParams.PROFILE));
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(result));
    }
}
