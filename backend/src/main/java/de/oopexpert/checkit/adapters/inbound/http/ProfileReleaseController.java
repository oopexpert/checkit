package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.application.ProfileReleaseService;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.ProfileRelease;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Map;

@Injectable
public class ProfileReleaseController {
    public static final String PATH = CheckProfileController.PATH + "/{profile}";
    private final ClientContextResolver contexts;
    private final ProfileReleaseService releases;
    private final JsonSupport json;

    public ProfileReleaseController(ClientContextResolver contexts, ProfileReleaseService releases, JsonSupport json) {
        this.contexts = contexts;
        this.releases = releases;
        this.json = json;
    }

    public void current(Context context) {
        ClientRef client = contexts.forManager(context.pathParam("client"));
        var current = releases.current(client, context.pathParam("profile"));
        context.contentType("application/json; charset=utf-8")
                .result(json.write(java.util.Collections.singletonMap("currentRelease",
                        current.<Object>map(ProfileReleaseController::response).orElse(null))));
    }

    public void release(Context context) {
        ClientRef client = contexts.forManager(context.pathParam("client"));
        ProfileRelease released = releases.release(client, context.pathParam("profile"));
        context.status(201).contentType("application/json; charset=utf-8").result(json.write(response(released)));
    }

    private static ReleaseResponse response(ProfileRelease release) {
        return new ReleaseResponse(release.releaseNumber(), release.releasedAt().toString(), release.releasedBy());
    }

    public record ReleaseResponse(int releaseNumber, String releasedAt, String releasedBy) { }
}
