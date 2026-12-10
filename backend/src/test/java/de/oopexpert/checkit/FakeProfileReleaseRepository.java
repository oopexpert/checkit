package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.NothingToReleaseException;
import de.oopexpert.checkit.domain.ProfileRelease;
import de.oopexpert.oopdi.annotation.Injectable;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Injectable(profiles = "test")
public class FakeProfileReleaseRepository extends ProfileReleaseRepositoryPort {
    private final Map<ReleaseKey, ProfileRelease> current = new HashMap<>();
    private final List<String> calls = new ArrayList<>();
    private RuntimeException freezeFailure;
    private RuntimeException lookupFailure;

    public List<String> calls() { return List.copyOf(calls); }
    public void reset() { current.clear(); calls.clear(); freezeFailure = null; lookupFailure = null; }
    public void failFreezeWith(RuntimeException failure) { freezeFailure = failure; }
    public void failLookupWith(RuntimeException failure) { lookupFailure = failure; }
    public void setCurrent(long clientId, long profileId, ProfileRelease release) {
        current.put(new ReleaseKey(clientId, profileId), release);
    }

    @Override
    public ProfileRelease freeze(long clientId, long profileId, String actor) {
        calls.add("freeze:" + clientId + ":" + profileId + ":" + actor);
        if (freezeFailure != null) throw freezeFailure;
        ReleaseKey key = new ReleaseKey(clientId, profileId);
        if (current.containsKey(key)) throw new NothingToReleaseException();
        ProfileRelease release = new ProfileRelease(1, Instant.parse("2026-12-10T12:00:00Z"), actor);
        current.put(key, release);
        return release;
    }

    @Override
    public Optional<ProfileRelease> findCurrent(long clientId, long profileId) {
        calls.add("findCurrent:" + clientId + ":" + profileId);
        if (lookupFailure != null) throw lookupFailure;
        return Optional.ofNullable(current.get(new ReleaseKey(clientId, profileId)));
    }

    @Override
    public Map<Long, Integer> findCurrentNumbers(long clientId) {
        calls.add("findCurrentNumbers:" + clientId);
        Map<Long, Integer> result = new HashMap<>();
        current.forEach((key, release) -> {
            if (key.clientId() == clientId) result.put(key.profileId(), release.releaseNumber());
        });
        return Map.copyOf(result);
    }

    private record ReleaseKey(long clientId, long profileId) { }
}
