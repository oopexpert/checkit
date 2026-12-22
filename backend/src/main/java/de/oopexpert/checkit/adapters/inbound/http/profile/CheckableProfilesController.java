package de.oopexpert.checkit.adapters.inbound.http.profile;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.application.CheckProfileService;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.List;
import java.util.Map;

/** Read access of members (inspector and manager) to the released profiles; the profile list itself stays manager-only. */
@Injectable
public class CheckableProfilesController {
    public static final String PATH = "/api/clients/" + PathParams.CLIENT_SEGMENT + "/checkable-profiles";
    private final CheckProfileService profiles;
    private final JsonSupport json;

    public CheckableProfilesController(CheckProfileService profiles, JsonSupport json) {
        this.profiles = profiles;
        this.json = json;
    }

    public void list(Context context) {
        List<CheckableProfileResponse> result = profiles.listCheckable(context.pathParam(PathParams.CLIENT)).stream()
                .map(profile -> new CheckableProfileResponse(profile.name(), profile.releaseNumber(), profile.releasedAt().toString()))
                .toList();
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(Map.of("profiles", result)));
    }

    public record CheckableProfileResponse(String name, int releaseNumber, String releasedAt) { }
}
