package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.ProfileReleaseRepositoryPort;
import de.oopexpert.checkit.domain.CheckProfileName;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.ProfileRelease;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.Optional;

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

    public Optional<ProfileRelease> current(ClientRef client, String profileName) {
        ClientRef manager = contexts.forManager(client.name());
        long profileId = findProfileId(manager, profileName);
        return releases.findCurrent(manager.id(), profileId);
    }

    public ProfileRelease release(ClientRef client, String profileName) {
        ClientRef manager = contexts.forManager(client.name());
        long profileId = findProfileId(manager, profileName);
        return releases.freeze(manager.id(), profileId, authentication.currentUser().username());
    }

    private long findProfileId(ClientRef client, String profileName) {
        return profiles.findByNameKey(client.id(), CheckProfileName.lookupKey(profileName))
                .orElseThrow(() -> new NotFoundException("PROFILE_NOT_FOUND")).id();
    }
}
