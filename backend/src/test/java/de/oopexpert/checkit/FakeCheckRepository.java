package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.check.Check;
import de.oopexpert.checkit.domain.check.CheckIdInUseException;
import de.oopexpert.checkit.domain.check.CheckCompletedException;
import de.oopexpert.checkit.domain.check.CheckNotCompletedException;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.check.CheckState;
import de.oopexpert.checkit.domain.check.CheckPutResult;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.release.ProfileNotReleasedException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Injectable(profiles = "test")
public class FakeCheckRepository extends CheckRepositoryPort {
    private final Map<UUID, Entry> checks = new HashMap<>();
    private final List<String> recordedCalls = new ArrayList<>();
    private final CheckProfileRepositoryPort profiles;
    private final ProfileReleaseRepositoryPort releases;
    private boolean reportOpenForNextFind;

    public FakeCheckRepository(CheckProfileRepositoryPort profiles, ProfileReleaseRepositoryPort releases,
            FakeClientRepository clients) {
        this.profiles = profiles;
        this.releases = releases;
        if (clients != null) clients.attachChecks(this::countForClient, this::deleteForClient); // null: oopdi proxy instance
    }

    private int countForClient(long clientId) {
        return (int) checks.values().stream().filter(entry -> entry.clientId() == clientId).count();
    }

    private void deleteForClient(long clientId) {
        checks.values().removeIf(entry -> entry.clientId() == clientId);
    }

    public List<String> calls() { return List.copyOf(recordedCalls); }

    public void reset() {
        checks.clear();
        recordedCalls.clear();
        reportOpenForNextFind = false;
    }

    public void reportOpenForNextFind() { reportOpenForNextFind = true; }

    @Override
    public CheckPutResult putWithStatus(CheckScope scope, UUID checkId, long profileId, String createdBy) {
        recordedCalls.add("put:" + scope.clientId() + ":" + checkId);
        Entry entry = checks.get(checkId);
        if (entry != null) {
            if (entry.clientId() != scope.clientId()
                    || (scope.owner() != null && !entry.check().createdBy().equals(scope.owner()))) {
                throw new CheckIdInUseException();
            }
            if (!entry.check().createdBy().equals(createdBy) || entry.profileId() != profileId) {
                throw new CheckIdInUseException();
            }
            return new CheckPutResult(entry.check(), false);
        }
        var profile = profiles.findAllByClient(scope.clientId()).stream()
                .filter(candidate -> candidate.id() == profileId).findFirst()
                .orElseThrow(() -> new NotFoundException("PROFILE_NOT_FOUND"));
        var release = releases.findCurrent(scope.clientId(), profileId).orElseThrow(ProfileNotReleasedException::new);
        Check check = new Check(checkId, profile.name().value(), release.releaseNumber(),
                Instant.parse("2026-12-10T12:00:00Z"), createdBy, CheckState.OPEN);
        checks.put(checkId, new Entry(scope.clientId(), profileId, check));
        return new CheckPutResult(check, true);
    }

    @Override
    public List<Check> list(CheckScope scope) {
        recordedCalls.add("list:" + scope.clientId() + ":" + scope.owner());
        return checks.values().stream().filter(entry -> entry.clientId() == scope.clientId())
                .filter(entry -> scope.owner() == null || entry.check().createdBy().equals(scope.owner()))
                .map(Entry::check).sorted(Comparator.comparing(Check::createdAt).reversed()).toList();
    }

    @Override
    public Optional<Check> find(CheckScope scope, UUID checkId) {
        recordedCalls.add("find:" + scope.clientId() + ":" + checkId);
        Optional<Check> found = visible(scope, checkId).map(Entry::check);
        if (!reportOpenForNextFind || found.isEmpty()) return found;
        reportOpenForNextFind = false;
        Check check = found.orElseThrow();
        return Optional.of(new Check(check.id(), check.profile(), check.releaseNumber(), check.createdAt(),
                check.createdBy(), CheckState.OPEN));
    }

    @Override
    public Check complete(CheckScope scope, UUID checkId) {
        recordedCalls.add("complete:" + scope.clientId() + ":" + checkId);
        Entry entry = visible(scope, checkId).orElseThrow(() -> new NotFoundException("CHECK_NOT_FOUND"));
        if (entry.check().state() == CheckState.COMPLETED) throw new CheckCompletedException();
        Check completed = new Check(entry.check().id(), entry.check().profile(), entry.check().releaseNumber(),
                entry.check().createdAt(), entry.check().createdBy(), CheckState.COMPLETED, Instant.now());
        checks.put(checkId, new Entry(entry.clientId(), entry.profileId(), completed));
        return completed;
    }

    @Override
    public Check reopen(CheckScope scope, UUID checkId) {
        recordedCalls.add("reopen:" + scope.clientId() + ":" + checkId);
        Entry entry = visible(scope, checkId).orElseThrow(() -> new NotFoundException("CHECK_NOT_FOUND"));
        if (entry.check().state() != CheckState.COMPLETED) throw new CheckNotCompletedException();
        Check reopened = new Check(entry.check().id(), entry.check().profile(), entry.check().releaseNumber(),
                entry.check().createdAt(), entry.check().createdBy(), CheckState.OPEN, null);
        checks.put(checkId, new Entry(entry.clientId(), entry.profileId(), reopened));
        return reopened;
    }

    @Override
    public void delete(CheckScope scope, UUID checkId, boolean mayDeleteCompleted) {
        recordedCalls.add("delete:" + scope.clientId() + ":" + checkId);
        Entry entry = visible(scope, checkId).orElseThrow(() -> new NotFoundException("CHECK_NOT_FOUND"));
        if (entry.check().state() == CheckState.COMPLETED && !mayDeleteCompleted) throw new AccessDeniedException();
        checks.remove(checkId);
    }

    private Optional<Entry> visible(CheckScope scope, UUID checkId) {
        return Optional.ofNullable(checks.get(checkId))
                .filter(entry -> entry.clientId() == scope.clientId())
                .filter(entry -> scope.owner() == null || entry.check().createdBy().equals(scope.owner()));
    }

    private record Entry(long clientId, long profileId, Check check) { }
}
