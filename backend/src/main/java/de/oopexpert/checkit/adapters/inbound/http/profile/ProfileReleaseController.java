package de.oopexpert.checkit.adapters.inbound.http.profile;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;

import de.oopexpert.checkit.application.ClientContextResolver;
import de.oopexpert.checkit.application.ProfileReleaseService;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.release.ProfileRelease;
import de.oopexpert.checkit.domain.release.ProfileReleaseStatus;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;

@Injectable
public class ProfileReleaseController {
    public static final String PATH = CheckProfileController.PATH + "/" + PathParams.PROFILE_SEGMENT;
    private final ClientContextResolver contexts;
    private final ProfileReleaseService releases;
    private final JsonSupport json;

    public ProfileReleaseController(ClientContextResolver contexts, ProfileReleaseService releases, JsonSupport json) {
        this.contexts = contexts;
        this.releases = releases;
        this.json = json;
    }

    public void current(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        ProfileReleaseStatus current = releases.current(client, context.pathParam(PathParams.PROFILE));
        context.contentType(JsonSupport.CONTENT_TYPE)
                .result(json.write(new StatusResponse(current.currentRelease() == null ? null : response(current.currentRelease()),
                        current.schemaChanged(), current.profileChanged(), current.changeToken())));
    }

    public void release(Context context) {
        ClientRef client = contexts.forManager(context.pathParam(PathParams.CLIENT));
        String profileName = context.pathParam(PathParams.PROFILE);
        releases.validateProfile(client, profileName);
        ReleaseRequest request = json.read(context, ReleaseRequest.class);
        ProfileRelease released = releases.release(client, profileName, request.changeToken());
        context.status(201).contentType(JsonSupport.CONTENT_TYPE).result(json.write(response(released)));
    }

    private static ReleaseResponse response(ProfileRelease release) {
        return new ReleaseResponse(release.releaseNumber(), release.releasedAt().toString(), release.releasedBy());
    }

    public record ReleaseResponse(int releaseNumber, String releasedAt, String releasedBy) { }
    public record StatusResponse(ReleaseResponse currentRelease, boolean schemaChanged, boolean profileChanged, String changeToken) { }
    public record ReleaseRequest(String changeToken) { }
}
