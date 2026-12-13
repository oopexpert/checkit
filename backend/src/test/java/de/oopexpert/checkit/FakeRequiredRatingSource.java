package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Injectable(profiles = "test")
public class FakeRequiredRatingSource extends RequiredRatingSourcePort {
    private RequiredRatingSource snapshot = new RequiredRatingSource(List.of(), List.of(), List.of(), List.of());
    private final List<String> calls = new ArrayList<>();

    public List<String> calls() { return List.copyOf(calls); }
    public void resetCalls() { calls.clear(); }
    public void reset() {
        snapshot = new RequiredRatingSource(List.of(), List.of(), List.of(), List.of());
        calls.clear();
    }
    public void setSnapshot(RequiredRatingSource snapshot) { this.snapshot = snapshot; }

    @Override public RequiredRatingSource load(long clientId, long profileId) {
        calls.add("load:" + clientId + ":" + profileId);
        return snapshot;
    }
}
