package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.ProfileReleaseRepositoryPort;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.release.ProfileRelease;
import de.oopexpert.checkit.domain.release.ProfileReleaseStatus;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class ProfileReleaseService {
    private final CheckProfileRepositoryPort profiles;
    private final ProfileReleaseRepositoryPort releases;
    private final AuthenticationPort authentication;
    private final ClientContextResolver contexts;

    public ProfileReleaseService(CheckProfileRepositoryPort profiles, ProfileReleaseRepositoryPort releases,
            AuthenticationPort authentication, ClientContextResolver contexts) {
        this.profiles = profiles;
        this.releases = releases;
        this.authentication = authentication;
        this.contexts = contexts;
    }

    public ProfileReleaseStatus current(ClientRef client, String profileName) {
        ClientRef manager = contexts.forManager(client.name());
        long profileId = findProfileId(manager, profileName);
        return releases.status(manager.id(), profileId);
    }

    public void validateProfile(ClientRef client, String profileName) {
        ClientRef manager = contexts.forManager(client.name());
        findProfileId(manager, profileName);
    }

    public ProfileRelease release(ClientRef client, String profileName, String changeToken) {
        ClientRef manager = contexts.forManager(client.name());
        long profileId = findProfileId(manager, profileName);
        if (changeToken == null || changeToken.isBlank()) {
            throw new ValidationException(List.of(new FieldError("changeToken", ErrorCodes.CHANGE_TOKEN_REQUIRED)));
        }
        return releases.freeze(manager.id(), profileId, authentication.currentUser().username(), changeToken);
    }

    private long findProfileId(ClientRef client, String profileName) {
        return profiles.findByNameKey(client.id(), CheckProfileName.lookupKey(profileName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND)).id();
    }
}
