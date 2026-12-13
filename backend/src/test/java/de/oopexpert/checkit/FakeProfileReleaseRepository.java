package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.release.NothingToReleaseException;
import de.oopexpert.checkit.domain.release.ChangeToken;
import de.oopexpert.checkit.domain.release.ProfileRelease;
import de.oopexpert.checkit.domain.release.ProfileReleaseStatus;
import de.oopexpert.checkit.domain.release.DraftChangedException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Injectable(profiles = "test")
public class FakeProfileReleaseRepository extends ProfileReleaseRepositoryPort {
    private final Map<ReleaseKey, ReleaseEntry> current = new HashMap<>();
    private final Map<Long, java.util.Set<Long>> schemaReleases = new HashMap<>();
    private final Map<Long, Map<String, Long>> schemaReleaseIds = new HashMap<>();
    private final Map<ReleaseKey, Draft> drafts = new HashMap<>();
    private final java.util.Set<ReleaseKey> profilesWithoutRequiredRatings = new java.util.HashSet<>();
    private final List<String> calls = new ArrayList<>();
    private RuntimeException freezeFailure;
    private RuntimeException lookupFailure;

    public List<String> calls() { return List.copyOf(calls); }
    public void reset() { current.clear(); drafts.clear(); schemaReleases.clear(); schemaReleaseIds.clear(); profilesWithoutRequiredRatings.clear(); calls.clear(); freezeFailure = null; lookupFailure = null; }
    public void failFreezeWith(RuntimeException failure) { freezeFailure = failure; }
    public void failLookupWith(RuntimeException failure) { lookupFailure = failure; }
    public void setCurrent(long clientId, long profileId, ProfileRelease release) {
        setCurrent(clientId, profileId, profileId, release);
    }
    public void setCurrent(long clientId, long profileId, long schemaReleaseId, ProfileRelease release) {
        ReleaseKey key = new ReleaseKey(clientId, profileId);
        Draft draft = drafts.getOrDefault(key, new Draft("schema", "profile", "Profile " + profileId));
        current.put(key, new ReleaseEntry(schemaReleaseId, release, draft));
        schemaReleases.computeIfAbsent(clientId, ignored -> new java.util.HashSet<>()).add(schemaReleaseId);
        schemaReleaseIds.computeIfAbsent(clientId, ignored -> new HashMap<>()).put(draft.schemaDigest(), schemaReleaseId);
    }
    public void setDraft(long clientId, long profileId, String schemaDigest, String profileDigest, String name) {
        drafts.put(new ReleaseKey(clientId, profileId), new Draft(schemaDigest, profileDigest, name));
    }
    public boolean hasRelease(long clientId, long profileId) {
        return current.containsKey(new ReleaseKey(clientId, profileId));
    }
    public void setHasRequiredRatings(long clientId, long profileId, boolean hasRequiredRatings) {
        ReleaseKey key = new ReleaseKey(clientId, profileId);
        if (hasRequiredRatings) profilesWithoutRequiredRatings.remove(key);
        else profilesWithoutRequiredRatings.add(key);
    }
    public void deleteClient(long clientId) {
        calls.add("deleteClient:" + clientId);
        current.keySet().removeIf(key -> key.clientId() == clientId);
        schemaReleases.remove(clientId);
        schemaReleaseIds.remove(clientId);
    }
    public boolean schemaReleaseExists(long clientId, long schemaReleaseId) {
        return schemaReleases.getOrDefault(clientId, java.util.Set.of()).contains(schemaReleaseId);
    }
    public int schemaReleaseCount(long clientId) {
        return schemaReleases.getOrDefault(clientId, java.util.Set.of()).size();
    }

    @Override
    public ProfileRelease freeze(long clientId, long profileId, String actor, String token) {
        calls.add("freeze:" + clientId + ":" + profileId + ":" + actor + ":" + token);
        if (freezeFailure != null) throw freezeFailure;
        ReleaseKey key = new ReleaseKey(clientId, profileId);
        Draft draft = drafts.getOrDefault(key, new Draft("schema", "profile", "Profile " + profileId));
        ReleaseEntry previous = current.get(key);
        boolean schemaChanged = previous == null || !draft.schemaDigest().equals(previous.draft().schemaDigest());
        boolean profileChanged = previous == null || !draft.profileDigest().equals(previous.draft().profileDigest())
                || !draft.name().equals(previous.draft().name());
        if (!schemaChanged && !profileChanged) throw new NothingToReleaseException();
        if (!ChangeToken.of(draft.schemaDigest(), draft.profileDigest(), draft.name()).equals(token)) {
            throw new DraftChangedException();
        }
        ProfileRelease release = new ProfileRelease(previous == null ? 1 : previous.release().releaseNumber() + 1,
                Instant.parse("2026-12-10T12:00:00Z"), actor);
        Map<String, Long> releasesByDigest = schemaReleaseIds.computeIfAbsent(clientId, ignored -> new HashMap<>());
        long schemaReleaseId = releasesByDigest.computeIfAbsent(draft.schemaDigest(), ignored ->
                releasesByDigest.values().stream().mapToLong(Long::longValue).max().orElse(0) + 1_000_000);
        current.put(key, new ReleaseEntry(schemaReleaseId, release, draft));
        schemaReleases.computeIfAbsent(clientId, ignored -> new java.util.HashSet<>()).add(schemaReleaseId);
        return release;
    }

    @Override
    public ProfileReleaseStatus status(long clientId, long profileId) {
        calls.add("status:" + clientId + ":" + profileId);
        if (lookupFailure != null) throw lookupFailure;
        ReleaseKey key = new ReleaseKey(clientId, profileId);
        Draft draft = drafts.getOrDefault(key, new Draft("schema", "profile", "Profile " + profileId));
        ReleaseEntry previous = current.get(key);
        boolean schemaChanged = previous == null || !draft.schemaDigest().equals(previous.draft().schemaDigest());
        boolean profileChanged = previous == null || !draft.profileDigest().equals(previous.draft().profileDigest())
                || !draft.name().equals(previous.draft().name());
        String token = schemaChanged || profileChanged ? ChangeToken.of(draft.schemaDigest(), draft.profileDigest(), draft.name()) : null;
        return new ProfileReleaseStatus(previous == null ? null : previous.release(), schemaChanged, profileChanged, token);
    }

    @Override
    public Optional<ProfileRelease> findCurrent(long clientId, long profileId) {
        calls.add("findCurrent:" + clientId + ":" + profileId);
        if (lookupFailure != null) throw lookupFailure;
        return Optional.ofNullable(current.get(new ReleaseKey(clientId, profileId))).map(ReleaseEntry::release);
    }

    @Override
    public boolean hasRequiredRatings(long clientId, long profileId) {
        calls.add("hasRequiredRatings:" + clientId + ":" + profileId);
        return hasRelease(clientId, profileId) && !profilesWithoutRequiredRatings.contains(new ReleaseKey(clientId, profileId));
    }

    @Override
    public Map<Long, Integer> findCurrentNumbers(long clientId) {
        calls.add("findCurrentNumbers:" + clientId);
        Map<Long, Integer> result = new HashMap<>();
        current.forEach((key, entry) -> {
            if (key.clientId() == clientId) result.put(key.profileId(), entry.release().releaseNumber());
        });
        return Map.copyOf(result);
    }

    @Override
    public Map<Long, ProfileRelease> findCurrentReleases(long clientId) {
        calls.add("findCurrentReleases:" + clientId);
        Map<Long, ProfileRelease> result = new HashMap<>();
        current.forEach((key, entry) -> {
            if (key.clientId() == clientId) result.put(key.profileId(), entry.release());
        });
        return Map.copyOf(result);
    }

    private record ReleaseKey(long clientId, long profileId) { }
    private record ReleaseEntry(long schemaReleaseId, ProfileRelease release, Draft draft) { }
    private record Draft(String schemaDigest, String profileDigest, String name) { }
}
