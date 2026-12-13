package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.profile.CheckProfile;
import de.oopexpert.checkit.domain.profile.CheckProfileAlreadyExistsException;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.release.ProfileReleasedException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Injectable(profiles = "test")
public class FakeCheckProfileRepository extends CheckProfileRepositoryPort {
    private final Map<Long, List<CheckProfile>> profiles = new HashMap<>();
    private final List<String> calls = new ArrayList<>();
    private final FakeQualityElementTypeRepository qualityTypes;
    private final FakeQualityElementRepository qualityElements;
    private final FakeClientRepository clients;
    private final FakeProfileReleaseRepository releases;
    private long nextId = 1;
    private String lastActor;

    public FakeCheckProfileRepository(FakeQualityElementTypeRepository qualityTypes,
            FakeQualityElementRepository qualityElements, FakeClientRepository clients,
            FakeProfileReleaseRepository releases) {
        this.qualityTypes = qualityTypes;
        this.qualityElements = qualityElements;
        this.clients = clients;
        this.releases = releases;
    }

    public List<String> calls() { return List.copyOf(calls); }
    public String lastActor() { return lastActor; }
    public void resetCalls() { calls.clear(); }
    public void reset() { profiles.clear(); calls.clear(); nextId = 1; lastActor = null; }

    @Override public void deleteWithQualityData(long clientId, long profileId) {
        calls.add("deleteWithQualityData");
        List<CheckProfile> clientProfiles = profiles.get(clientId);
        if (clientProfiles == null || clientProfiles.stream().noneMatch(profile -> profile.id() == profileId)) {
            throw new NotFoundException("PROFILE_NOT_FOUND");
        }
        if (releases.hasRelease(clientId, profileId)) throw new ProfileReleasedException();
        clientProfiles.removeIf(profile -> profile.id() == profileId);
        clients.adjustProfileCount(clientId, -1);
        qualityElements.deleteByProfile(clientId, profileId);
        qualityTypes.deleteByProfile(clientId, profileId);
    }

    @Override
    public List<CheckProfile> findAllByClient(long clientId) {
        calls.add("findAllByClient");
        return List.copyOf(profiles.getOrDefault(clientId, List.of()));
    }

    @Override
    public Optional<CheckProfile> findByNameKey(long clientId, String nameKey) {
        calls.add("findByNameKey");
        return lookup(clientId, nameKey);
    }

    @Override
    public CheckProfile create(long clientId, CheckProfileName name, String actor) {
        calls.add("create");
        lastActor = actor;
        if (lookup(clientId, name.key()).isPresent()) throw new CheckProfileAlreadyExistsException();
        CheckProfile created = new CheckProfile(nextId++, name, 0);
        profiles.computeIfAbsent(clientId, ignored -> new ArrayList<>()).add(created);
        clients.adjustProfileCount(clientId, 1);
        return created;
    }

    @Override
    public CheckProfile rename(long clientId, long profileId, CheckProfileName name, String actor, long expectedVersion) {
        calls.add("rename");
        lastActor = actor;
        List<CheckProfile> clientProfiles = profiles.getOrDefault(clientId, List.of());
        int index = -1;
        for (int candidate = 0; candidate < clientProfiles.size(); candidate++) {
            if (clientProfiles.get(candidate).id() == profileId) { index = candidate; break; }
        }
        if (index < 0) throw new NotFoundException("PROFILE_NOT_FOUND");
        CheckProfile current = clientProfiles.get(index);
        if (current.version() != expectedVersion) throw new VersionConflictException();
        if (lookup(clientId, name.key()).filter(other -> other.id() != profileId).isPresent()) {
            throw new CheckProfileAlreadyExistsException();
        }
        CheckProfile updated = new CheckProfile(profileId, name, current.version() + 1);
        clientProfiles.set(index, updated);
        return updated;
    }

    public CheckProfile create(long clientId, String rawName, String actor) {
        return create(clientId, CheckProfileName.from(rawName), actor);
    }

    private Optional<CheckProfile> lookup(long clientId, String nameKey) {
        return profiles.getOrDefault(clientId, List.of()).stream()
                .filter(profile -> profile.name().key().equals(nameKey)).findFirst();
    }

}
