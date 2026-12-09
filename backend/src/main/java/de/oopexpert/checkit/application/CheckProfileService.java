package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.domain.CheckProfile;
import de.oopexpert.checkit.domain.CheckProfileAlreadyExistsException;
import de.oopexpert.checkit.domain.CheckProfileName;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;

@Injectable
public class CheckProfileService {
    private final CheckProfileRepositoryPort profiles;
    private final AuthenticationPort authentication;

    public CheckProfileService(CheckProfileRepositoryPort profiles, AuthenticationPort authentication) {
        this.profiles = profiles;
        this.authentication = authentication;
    }

    public List<CheckProfileView> list(ClientRef client) {
        return profiles.findAllByClient(client.id()).stream()
                .sorted(GermanOrder.comparator(profile -> profile.name().value()))
                .map(CheckProfileService::view)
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
                .orElseThrow(() -> new NotFoundException("PROFILE_NOT_FOUND"));
    }

    private static CheckProfileView view(CheckProfile profile) {
        return new CheckProfileView(profile.name().value(), profile.version());
    }

    public record CheckProfileView(String name, long version) { }
    public record CheckProfileDetailView(String name, long version, String clientName) { }
}
