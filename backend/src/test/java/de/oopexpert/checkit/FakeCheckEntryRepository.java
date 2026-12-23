package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.check.CheckEntry;
import de.oopexpert.checkit.domain.check.CheckEntryKey;
import de.oopexpert.checkit.domain.check.CheckItemNotFoundException;
import de.oopexpert.checkit.domain.check.CheckItemRules;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.check.CheckState;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.check.RequiredRatings;
import de.oopexpert.checkit.domain.check.UnitExclusionRules;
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
    private final Map<UnitEntryId, String> excludedUnits = new HashMap<>();
    /** Names behind the ids handed out by resolve, needed to address the draft default quantity in the follow-up. */
    private final Map<Long, ItemRef> itemRefs = new HashMap<>();
    private final List<String> recordedCalls = new ArrayList<>();
    private final FakeCheckRepository checks;
    private final FakeReleaseRequiredRatingSource source;

    public FakeCheckEntryRepository(FakeCheckRepository checks, FakeReleaseRequiredRatingSource source) {
        this.checks = checks;
        this.source = source;
    }

    public List<String> calls() { return List.copyOf(recordedCalls); }
    public void reset() { entries.clear(); excludedUnits.clear(); itemRefs.clear(); recordedCalls.clear(); }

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
        itemRefs.put(assignmentId, new ItemRef(selected.unitUnderTest(), selected.checkElementType()));
        return new CheckEntryKey(unitId, assignmentId, qualityId);
    }

    @Override public CheckEntry putQuantity(CheckScope scope, UUID id, long unit, long item, BigDecimal quantity, String actor) {
        recordedCalls.add("putQuantity:" + id);
        visible(scope, id);
        requireUnitIncluded(scope, id, unit);
        return mutate(scope, id, unit, item, state -> CheckItemRules.setQuantity(state, quantity),
                accepted -> followUp(scope, id, unit, item, accepted, actor));
    }

    @Override public CheckEntry putRating(CheckScope scope, UUID id, long unit, long item, long quality, BigDecimal value) {
        recordedCalls.add("putRating:" + id);
        visible(scope, id);
        requireUnitIncluded(scope, id, unit);
        return mutate(scope, id, unit, item, state -> CheckItemRules.setRating(state, quality, value));
    }

    @Override public CheckEntry putRatingNote(CheckScope scope, UUID id, long unit, long item, long quality, boolean notRated,
            String comment) {
        recordedCalls.add("putRatingNote:" + id);
        visible(scope, id);
        requireUnitIncluded(scope, id, unit);
        return mutate(scope, id, unit, item, state -> CheckItemRules.setRatingNote(state, quality, notRated, comment));
    }

    @Override public CheckEntry putRatings(CheckScope scope, UUID id, long unit, long item, Map<Long, BigDecimal> values) {
        recordedCalls.add("putRatings:" + id);
        visible(scope, id);
        requireUnitIncluded(scope, id, unit);
        return mutate(scope, id, unit, item, state -> {
            CheckEntry changed = state;
            for (var entry : values.entrySet()) changed = CheckItemRules.setRating(changed, entry.getKey(), entry.getValue());
            return changed;
        });
    }

    @Override public CheckEntry putReason(CheckScope scope, UUID id, long unit, long item, String reason) {
        recordedCalls.add("putReason:" + id);
        visible(scope, id);
        requireUnitIncluded(scope, id, unit);
        return mutate(scope, id, unit, item, state -> CheckItemRules.setReason(state, reason));
    }

    @Override public long resolveUnit(CheckScope scope, UUID checkId, String unit) {
        recordedCalls.add("resolveUnit:" + checkId + ":" + unit);
        checks.find(scope, checkId).orElseThrow(() -> new NotFoundException("CHECK_NOT_FOUND"));
        var matches = RequiredRatings.compute(source.load(scope.clientId(), checkId, scope.owner())).ratings().stream()
                .filter(rating -> rating.unitUnderTest().equals(unit)).toList();
        if (matches.isEmpty()) throw new CheckItemNotFoundException();
        return stableId("unit:" + unit);
    }

    @Override public CheckEntry putUnitReason(CheckScope scope, UUID id, long unit, String reason) {
        recordedCalls.add("putUnitReason:" + id);
        visible(scope, id);
        String normalized = UnitExclusionRules.normalizeReason(reason);
        var unitKey = new UnitEntryId(scope.clientId(), id, unit);
        if (normalized == null) excludedUnits.remove(unitKey);
        else {
            excludedUnits.put(unitKey, normalized);
            entries.keySet().removeIf(key -> key.clientId() == scope.clientId() && key.checkId().equals(id)
                    && key.unitId() == unit);
        }
        return new CheckEntry(null, null, Map.of(), Map.of(), Map.of(), normalized);
    }

    @Override public CheckEntry find(CheckScope scope, UUID id, long unit, long item) {
        recordedCalls.add("findEntry:" + id);
        CheckEntry entry = entries.getOrDefault(new EntryId(scope.clientId(), id, unit, item), new CheckEntry(null, null, Map.of()));
        String unitReason = excludedUnits.get(new UnitEntryId(scope.clientId(), id, unit));
        return new CheckEntry(entry.quantity(), entry.reason(), entry.ratings(), entry.notRated(), entry.comments(), unitReason);
    }

    /** Follow-up of the default quantity: only for an accepted, non-empty quantity (cleared = unchanged). */
    private void followUp(CheckScope scope, UUID id, long unit, long item, CheckEntry accepted, String actor) {
        ItemRef ref = itemRefs.get(item);
        if (accepted.quantity() == null || ref == null) return;
        if (source.followUp(scope.clientId(), ref.unit(), ref.item(), accepted.quantity(), actor)) {
            recordedCalls.add("followUp:" + ref.unit() + ":" + ref.item() + ":" + accepted.quantity().toPlainString() + ":" + actor);
        }
    }

    private CheckEntry mutate(CheckScope scope, UUID id, long unit, long item,
            java.util.function.UnaryOperator<CheckEntry> mutation) {
        return mutate(scope, id, unit, item, mutation, accepted -> { });
    }

    /** {@code afterAccepted} runs before the row is stored: a failure there stores nothing (one transaction). */
    private CheckEntry mutate(CheckScope scope, UUID id, long unit, long item,
            java.util.function.UnaryOperator<CheckEntry> mutation, java.util.function.Consumer<CheckEntry> afterAccepted) {
        var key = new EntryId(scope.clientId(), id, unit, item);
        CheckEntry current = entries.getOrDefault(key, new CheckEntry(null, null, Map.of()));
        String unitReason = excludedUnits.get(new UnitEntryId(scope.clientId(), id, unit));
        CheckEntry changed = mutation.apply(new CheckEntry(current.quantity(), current.reason(), current.ratings(),
                current.notRated(), current.comments(), unitReason));
        afterAccepted.accept(changed);
        if (changed.isEmpty()) entries.remove(key);
        else entries.put(key, changed);
        return changed;
    }

    private void visible(CheckScope scope, UUID id) {
        var check = checks.find(scope, id).orElseThrow(() -> new NotFoundException("CHECK_NOT_FOUND"));
        if (check.state() == CheckState.COMPLETED) {
            throw new de.oopexpert.checkit.domain.check.CheckCompletedException();
        }
    }

    private void requireUnitIncluded(CheckScope scope, UUID id, long unit) {
        if (excludedUnits.containsKey(new UnitEntryId(scope.clientId(), id, unit))) {
            throw new de.oopexpert.checkit.domain.check.UnitExcludedException();
        }
    }

    private static long stableId(String value) { return Integer.toUnsignedLong(value.hashCode()) + 1; }
    private record ItemRef(String unit, String item) { }
    private record UnitEntryId(long clientId, UUID checkId, long unitId) { }
    private record EntryId(long clientId, UUID checkId, long unitId, long itemId) { }
}
