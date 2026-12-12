package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.CheckEntry;
import de.oopexpert.checkit.domain.CheckEntryKey;
import de.oopexpert.checkit.domain.CheckItemNotFoundException;
import de.oopexpert.checkit.domain.CheckItemRules;
import de.oopexpert.checkit.domain.CheckScope;
import de.oopexpert.checkit.domain.CheckState;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.RequiredRatings;
import de.oopexpert.oopdi.annotation.Injectable;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.LinkedHashMap;
import java.util.UUID;

@Injectable(profiles = "test")
public class FakeCheckEntryRepository extends CheckEntryRepositoryPort {
    private final Map<EntryId, CheckEntry> entries = new HashMap<>();
    private final List<String> recordedCalls = new ArrayList<>();
    private final FakeCheckRepository checks;
    private final FakeReleaseRequiredRatingSource source;

    public FakeCheckEntryRepository(FakeCheckRepository checks, FakeReleaseRequiredRatingSource source) {
        this.checks = checks;
        this.source = source;
    }

    public List<String> calls() { return List.copyOf(recordedCalls); }
    public void reset() { entries.clear(); recordedCalls.clear(); }

    @Override public CheckEntryKey resolve(CheckScope scope, UUID checkId, String unit, String item, String quality) {
        recordedCalls.add("resolve:" + checkId + ":" + unit + ":" + item + ":" + quality);
        checks.find(scope, checkId).orElseThrow(() -> new NotFoundException("CHECK_NOT_FOUND"));
        RequiredRatings required = RequiredRatings.compute(source.load(scope.clientId(), checkId, scope.owner()));
        var matches = required.ratings().stream().filter(rating -> rating.unitUnderTest().equals(unit)
                && rating.checkElementType().equals(item) && (quality == null || rating.qualityElementType().equals(quality))).toList();
        if (matches.isEmpty()) throw new CheckItemNotFoundException();
        var selected = matches.getFirst();
        long unitId = stableId("unit:" + selected.unitUnderTest());
        long assignmentId = stableId("item:" + selected.unitUnderTest() + ":" + selected.checkElementType());
        long qualityId = quality == null ? 0 : stableId("quality:" + quality);
        return new CheckEntryKey(unitId, assignmentId, qualityId);
    }

    @Override public CheckEntry putQuantity(CheckScope scope, UUID id, long unit, long item, BigDecimal quantity) {
        recordedCalls.add("putQuantity:" + id);
        visible(scope, id, true);
        return mutate(scope, id, unit, item, state -> CheckItemRules.setQuantity(state, quantity));
    }

    @Override public CheckEntry putRating(CheckScope scope, UUID id, long unit, long item, long quality, BigDecimal value) {
        recordedCalls.add("putRating:" + id);
        visible(scope, id, true);
        return mutate(scope, id, unit, item, state -> CheckItemRules.setRating(state, quality, value));
    }

    @Override public CheckEntry putRatingReason(CheckScope scope, UUID id, long unit, long item, long quality, String reason) {
        recordedCalls.add("putRatingReason:" + id);
        visible(scope, id, true);
        return mutate(scope, id, unit, item, state -> CheckItemRules.setRatingReason(state, quality, reason));
    }

    @Override public CheckEntry putRatings(CheckScope scope, UUID id, long unit, long item, Map<Long, BigDecimal> values) {
        recordedCalls.add("putRatings:" + id);
        visible(scope, id, true);
        return mutate(scope, id, unit, item, state -> {
            CheckEntry changed = state;
            for (var entry : values.entrySet()) changed = CheckItemRules.setRating(changed, entry.getKey(), entry.getValue());
            return changed;
        });
    }

    @Override public CheckEntry putReason(CheckScope scope, UUID id, long unit, long item, String reason) {
        recordedCalls.add("putReason:" + id);
        visible(scope, id, true);
        return mutate(scope, id, unit, item, state -> CheckItemRules.setReason(state, reason));
    }

    @Override public CheckEntry find(CheckScope scope, UUID id, long unit, long item) {
        recordedCalls.add("findEntry:" + id);
        return entries.getOrDefault(new EntryId(scope.clientId(), id, unit, item), new CheckEntry(null, null, Map.of()));
    }

    private CheckEntry mutate(CheckScope scope, UUID id, long unit, long item,
            java.util.function.UnaryOperator<CheckEntry> mutation) {
        var key = new EntryId(scope.clientId(), id, unit, item);
        CheckEntry changed = mutation.apply(entries.getOrDefault(key, new CheckEntry(null, null, Map.of())));
        if (changed.isEmpty()) entries.remove(key);
        else entries.put(key, changed);
        return changed;
    }

    private void visible(CheckScope scope, UUID id, boolean writing) {
        var check = checks.find(scope, id).orElseThrow(() -> new NotFoundException("CHECK_NOT_FOUND"));
        if (writing && check.state() == CheckState.COMPLETED) throw new de.oopexpert.checkit.domain.CheckCompletedException();
    }

    private static long stableId(String value) { return Integer.toUnsignedLong(value.hashCode()) + 1; }
    private record EntryId(long clientId, UUID checkId, long unitId, long itemId) { }
}
