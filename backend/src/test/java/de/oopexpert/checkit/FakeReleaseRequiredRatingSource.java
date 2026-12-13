package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Injectable(profiles = "test")
public class FakeReleaseRequiredRatingSource extends ReleaseRequiredRatingSourcePort {
    private final Map<Key, RequiredRatingSource> snapshots = new HashMap<>();
    private final List<String> recordedCalls = new ArrayList<>();

    public void reset() { snapshots.clear(); recordedCalls.clear(); }
    public void setSnapshot(long clientId, UUID checkId, RequiredRatingSource snapshot) {
        snapshots.put(new Key(clientId, checkId), snapshot);
    }
    public List<String> calls() { return List.copyOf(recordedCalls); }

    @Override public RequiredRatingSource load(long clientId, UUID checkId, String owner) {
        recordedCalls.add("load:" + clientId + ":" + checkId + ":" + owner);
        return snapshots.getOrDefault(new Key(clientId, checkId), new RequiredRatingSource(List.of(), List.of(), List.of(), List.of()));
    }

    private record Key(long clientId, UUID checkId) { }
}
