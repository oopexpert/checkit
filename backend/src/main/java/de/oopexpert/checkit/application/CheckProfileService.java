package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.ProfileReleaseRepositoryPort;
import de.oopexpert.checkit.domain.profile.CheckProfile;
import de.oopexpert.checkit.domain.profile.CheckProfileAlreadyExistsException;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.release.ProfileRelease;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class CheckProfileService {
    private final CheckProfileRepositoryPort profiles;
    private final AuthenticationPort authentication;
    private final ProfileReleaseRepositoryPort releases;
    private final ClientContextResolver contexts;

    public CheckProfileService(CheckProfileRepositoryPort profiles, AuthenticationPort authentication,
            ProfileReleaseRepositoryPort releases, ClientContextResolver contexts) {
        this.profiles = profiles;
        this.authentication = authentication;
        this.releases = releases;
        this.contexts = contexts;
    }

    /** Released profiles (name, current release number and date) for members of the client: manager and inspector. */
    public List<CheckableProfileView> listCheckable(String clientName) {
        ClientRef client = contexts.forInspector(clientName);
        List<CheckProfile> found = profiles.findAllByClient(client.id());
        Map<Long, ProfileRelease> current = releases.findCurrentReleases(client.id());
        return found.stream()
                .filter(profile -> current.containsKey(profile.id()))
                .sorted(GermanOrder.comparator(profile -> profile.name().value()))
                .map(profile -> new CheckableProfileView(profile.name().value(),
                        current.get(profile.id()).releaseNumber(), current.get(profile.id()).releasedAt()))
                .toList();
    }

    public List<ProfileListView> list(ClientRef client) {
        List<CheckProfile> found = profiles.findAllByClient(client.id());
        Map<Long, Integer> currentNumbers = releases.findCurrentNumbers(client.id());
        return found.stream()
                .sorted(GermanOrder.comparator(profile -> profile.name().value()))
                .map(profile -> new ProfileListView(profile.name().value(), profile.version(), currentNumbers.get(profile.id())))
                .toList();
    }

    public CheckProfileView create(ClientRef client, String rawName) {
        CheckProfileName name = CheckProfileName.from(rawName);
        if (profiles.findByNameKey(client.id(), name.key()).isPresent()) {
            throw new CheckProfileAlreadyExistsException();
        }
        return view(profiles.create(client.id(), name, authentication.currentUser().username()));
    }

    public CheckProfileDetailView get(ClientRef client, String rawName) {
        return profiles.findByNameKey(client.id(), CheckProfileName.lookupKey(rawName))
                .map(profile -> new CheckProfileDetailView(profile.name().value(), profile.version(), client.name()))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND));
    }

    public CheckProfileView rename(ClientRef client, String pathName, String rawName, long expectedVersion) {
        CheckProfileName name = CheckProfileName.from(rawName);
        CheckProfile current = profiles.findByNameKey(client.id(), CheckProfileName.lookupKey(pathName))
                .filter(profile -> profile.name().value().equals(pathName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND));
        if (current.name().value().equals(name.value())) return view(current);
        if (current.version() != expectedVersion) throw new VersionConflictException();
        profiles.findByNameKey(client.id(), name.key()).filter(other -> other.id() != current.id())
                .ifPresent(other -> { throw new CheckProfileAlreadyExistsException(); });
        return view(profiles.rename(client.id(), current.id(), name, authentication.currentUser().username(), expectedVersion));
    }

    public void delete(ClientRef client, String profileName) {
        CheckProfile profile = profiles.findByNameKey(client.id(), CheckProfileName.lookupKey(profileName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND));
        profiles.deleteWithQualityData(client.id(), profile.id());
    }

    private static CheckProfileView view(CheckProfile profile) {
        return new CheckProfileView(profile.name().value(), profile.version());
    }

    public record CheckProfileView(String name, long version) { }
    public record ProfileListView(String name, long version, Integer currentReleaseNumber) { }
    public record CheckableProfileView(String name, int releaseNumber, java.time.Instant releasedAt) { }
    public record CheckProfileDetailView(String name, long version, String clientName) { }
}
