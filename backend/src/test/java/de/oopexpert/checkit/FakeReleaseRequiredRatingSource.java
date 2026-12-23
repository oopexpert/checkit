package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.oopdi.annotation.Injectable;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Frozen structure of a check plus the small draft state (per client, like the one draft schema) needed for the implicit default-quantity follow-up:
 * the default quantity is read from the draft row if one exists (a NULL there is a cleared value, no fallback) and
 * only falls back to the frozen value when the draft row does not exist (any more).
 */
@Injectable(profiles = "test")
public class FakeReleaseRequiredRatingSource extends ReleaseRequiredRatingSourcePort {
    private final Map<Key, RequiredRatingSource> snapshots = new HashMap<>();
    private final Map<Long, Map<ItemKey, DraftRow>> draftRows = new HashMap<>();
    private final Map<Long, Set<ItemKey>> draftParentsGone = new HashMap<>();
    private final List<String> recordedCalls = new ArrayList<>();
    private RuntimeException nextFollowUpFailure;

    public void reset() {
        snapshots.clear();
        draftRows.clear();
        draftParentsGone.clear();
        recordedCalls.clear();
        nextFollowUpFailure = null;
    }
    public void setSnapshot(long clientId, UUID checkId, RequiredRatingSource snapshot) {
        snapshots.put(new Key(clientId, checkId), snapshot);
    }
    public List<String> calls() { return List.copyOf(recordedCalls); }

    /** A draft check element exists for the item; {@code null} is a deliberately cleared default quantity. */
    public void setDraftDefault(long clientId, String unit, String item, BigDecimal quantity) {
        draftRows.computeIfAbsent(clientId, ignored -> new HashMap<>())
                .put(new ItemKey(unit, item), new DraftRow(quantity, "manager", false));
    }

    /** The manager removed the draft check element: the frozen value is the fallback again. */
    public void removeDraftRow(long clientId, String unit, String item) {
        Map<ItemKey, DraftRow> rows = draftRows.get(clientId);
        if (rows != null) rows.remove(new ItemKey(unit, item));
    }

    /** The draft unit or assignment of the item was deleted or re-created (other origin): nothing may be written. */
    public void markDraftParentGone(long clientId, String unit, String item) {
        draftParentsGone.computeIfAbsent(clientId, ignored -> new HashSet<>()).add(new ItemKey(unit, item));
    }

    public void failNextFollowUp(RuntimeException failure) { nextFollowUpFailure = failure; }

    public Optional<DraftRow> draftRow(long clientId, String unit, String item) {
        return Optional.ofNullable(draftRows.getOrDefault(clientId, Map.of()).get(new ItemKey(unit, item)));
    }

    /**
     * Upsert rule of the persistence adapter: a missing draft row is created (creator = actor, automatic), an existing
     * one only gets the new default quantity. Returns false (and writes nothing, no error) if the draft unit or
     * assignment no longer exists.
     */
    public boolean followUp(long clientId, String unit, String item, BigDecimal quantity, String actor) {
        if (nextFollowUpFailure != null) {
            RuntimeException failure = nextFollowUpFailure;
            nextFollowUpFailure = null;
            throw failure;
        }
        ItemKey itemKey = new ItemKey(unit, item);
        if (draftParentsGone.getOrDefault(clientId, Set.of()).contains(itemKey)) return false;
        Map<ItemKey, DraftRow> rows = draftRows.computeIfAbsent(clientId, ignored -> new HashMap<>());
        DraftRow existing = rows.get(itemKey);
        rows.put(itemKey, existing == null ? new DraftRow(quantity, actor, true)
                : new DraftRow(quantity, existing.createdBy(), existing.autoCreated()));
        return true;
    }

    @Override public RequiredRatingSource load(long clientId, UUID checkId, String owner) {
        recordedCalls.add("load:" + clientId + ":" + checkId + ":" + owner);
        Key key = new Key(clientId, checkId);
        RequiredRatingSource snapshot = snapshots.getOrDefault(key, new RequiredRatingSource(List.of(), List.of(), List.of(), List.of()));
        Map<ItemKey, DraftRow> rows = draftRows.getOrDefault(clientId, Map.of());
        if (rows.isEmpty()) return snapshot;
        List<RequiredRatingSource.CheckElement> merged = new ArrayList<>();
        Set<ItemKey> seen = new HashSet<>();
        for (var element : snapshot.checkElements()) {
            ItemKey itemKey = new ItemKey(element.unitUnderTest(), element.checkElementType());
            seen.add(itemKey);
            DraftRow row = rows.get(itemKey);
            merged.add(row == null ? element
                    : new RequiredRatingSource.CheckElement(element.unitUnderTest(), element.checkElementType(), row.quantity()));
        }
        rows.forEach((itemKey, row) -> {
            if (!seen.contains(itemKey)) {
                merged.add(new RequiredRatingSource.CheckElement(itemKey.unit(), itemKey.item(), row.quantity()));
            }
        });
        return new RequiredRatingSource(snapshot.units(), snapshot.assignments(), snapshot.qualityElements(), merged);
    }

    public record DraftRow(BigDecimal quantity, String createdBy, boolean autoCreated) { }
    private record Key(long clientId, UUID checkId) { }
    private record ItemKey(String unit, String item) { }
}
