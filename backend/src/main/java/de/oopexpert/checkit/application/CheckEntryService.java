package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckEntryRepositoryPort;
import de.oopexpert.checkit.CheckRepositoryPort;
import de.oopexpert.checkit.ReleaseRequiredRatingSourcePort;
import de.oopexpert.checkit.domain.check.Check;
import de.oopexpert.checkit.domain.check.CheckCompletedException;
import de.oopexpert.checkit.domain.check.CheckEntry;
import de.oopexpert.checkit.domain.check.CheckEntryKey;
import de.oopexpert.checkit.domain.check.CheckItemNotFoundException;
import de.oopexpert.checkit.domain.check.CheckItemRules;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.check.CheckState;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.check.RatingStates;
import de.oopexpert.checkit.domain.check.ItemOrder;
import de.oopexpert.checkit.domain.check.NaturalNameOrder;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.checkit.domain.check.RequiredRatings;
import de.oopexpert.checkit.domain.check.UnitExclusionRules;
import de.oopexpert.oopdi.annotation.Injectable;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class CheckEntryService {
    private final ClientContextResolver contexts;
    private final AuthenticationPort authentication;
    private final CheckRepositoryPort checks;
    private final ReleaseRequiredRatingSourcePort source;
    private final CheckEntryRepositoryPort entries;

    public CheckEntryService(ClientContextResolver contexts, AuthenticationPort authentication, CheckRepositoryPort checks,
            ReleaseRequiredRatingSourcePort source, CheckEntryRepositoryPort entries) {
        this.contexts = contexts;
        this.authentication = authentication;
        this.checks = checks;
        this.source = source;
        this.entries = entries;
    }

    public ItemView setQuantity(String clientName, String checkId, String unit, String item, Number quantity) {
        Access access = access(clientName, checkId, true);
        requireRequiredItem(access, unit, item, null);
        String qualityName = RequiredRatings.compute(source.load(access.client().id(), access.id(), access.scope().owner()))
                .ratings().stream().filter(rating -> rating.unitUnderTest().equals(unit) && rating.checkElementType().equals(item))
                .findFirst().orElseThrow().qualityElementType();
        CheckEntryKey key = resolve(access, unit, item, qualityName);
        entries.putQuantity(access.scope(), access.id(), key.unitId(), key.assignmentId(), decimal(quantity, "quantity"),
                authentication.currentUser().username());
        return item(access, unit, item);
    }

    public void authorizeWrite(String clientName, String checkId) {
        access(clientName, checkId, true);
    }

    public ItemView setRating(String clientName, String checkId, String unit, String item, String quality, Number value) {
        Access access = access(clientName, checkId, true);
        requireRequiredItem(access, unit, item, quality);
        CheckEntryKey key = resolve(access, unit, item, quality);
        entries.putRating(access.scope(), access.id(), key.unitId(), key.assignmentId(), key.qualityId(), decimal(value, "value"));
        return item(access, unit, item);
    }

    /** Deprecated alias of {@link #setRatingNote}: a reason means "not rated", no reason means "rated, no comment". */
    public ItemView setRatingReason(String clientName, String checkId, String unit, String item, String quality, String reason) {
        Access access = access(clientName, checkId, true);
        String normalized = CheckItemRules.normalizeRatingReason(reason);
        return putRatingNote(access, unit, item, quality, normalized != null, normalized);
    }

    /** Sets the complete note state of one row: "not rated" with required justification, or "rated" with optional comment. */
    public ItemView setRatingNote(String clientName, String checkId, String unit, String item, String quality,
            boolean notRated, String comment) {
        Access access = access(clientName, checkId, true);
        String text = CheckItemRules.normalizeComment(comment);
        // Syntax check before any path lookup and before the repository is reached.
        if (notRated && text == null) {
            throw new ValidationException(List.of(new FieldError("comment", ErrorCodes.REASON_REQUIRED)));
        }
        return putRatingNote(access, unit, item, quality, notRated, text);
    }

    private ItemView putRatingNote(Access access, String unit, String item, String quality, boolean notRated, String text) {
        requireRequiredItem(access, unit, item, quality);
        CheckEntryKey key = resolve(access, unit, item, quality);
        entries.putRatingNote(access.scope(), access.id(), key.unitId(), key.assignmentId(), key.qualityId(), notRated, text);
        return item(access, unit, item);
    }

    public ItemView setReason(String clientName, String checkId, String unit, String item, String reason) {
        Access access = access(clientName, checkId, true);
        String normalized = CheckItemRules.normalizeReason(reason);
        requireRequiredItem(access, unit, item, null);
        String qualityName = RequiredRatings.compute(source.load(access.client().id(), access.id(), access.scope().owner()))
                .ratings().stream().filter(rating -> rating.unitUnderTest().equals(unit) && rating.checkElementType().equals(item))
                .findFirst().orElseThrow().qualityElementType();
        CheckEntryKey key = resolve(access, unit, item, qualityName);
        entries.putReason(access.scope(), access.id(), key.unitId(), key.assignmentId(), normalized);
        return item(access, unit, item);
    }

    public UnitView setUnitReason(String clientName, String checkId, String unit, String reason) {
        Access access = access(clientName, checkId, true);
        String normalized = UnitExclusionRules.normalizeReason(reason);
        RequiredRatings required = requiredRatings(access);
        requireUnit(required, unit);
        long unitId = entries.resolveUnit(access.scope(), access.id(), unit);
        entries.putUnitReason(access.scope(), access.id(), unitId, normalized);
        return unit(access, required, unit);
    }

    public ItemView setRatings(String clientName, String checkId, String unit, String item, Map<String, Number> values) {
        Access access = access(clientName, checkId, true);
        RequiredRatings required = RequiredRatings.compute(source.load(access.client().id(), access.id(), access.scope().owner()));
        Map<Long, BigDecimal> resolved = new LinkedHashMap<>();
        CheckEntryKey itemKey = null;
        boolean foundItem = required.ratings().stream().anyMatch(rating -> rating.unitUnderTest().equals(unit)
                && rating.checkElementType().equals(item));
        if (!foundItem) throw new de.oopexpert.checkit.domain.check.CheckItemNotFoundException();
        for (var entry : values.entrySet()) {
            requireRequiredItem(required, unit, item, entry.getKey());
            CheckEntryKey key = resolve(access, unit, item, entry.getKey());
            if (itemKey == null) itemKey = key;
            resolved.put(key.qualityId(), decimal(entry.getValue(), "value"));
        }
        if (itemKey == null) {
            var qualityName = required.ratings().stream().filter(rating -> rating.unitUnderTest().equals(unit)
                    && rating.checkElementType().equals(item)).findFirst().orElseThrow().qualityElementType();
            itemKey = resolve(access, unit, item, qualityName);
        }
        entries.putRatings(access.scope(), access.id(), itemKey.unitId(), itemKey.assignmentId(), resolved);
        return item(access, unit, item);
    }

    public View get(String clientName, String checkId) {
        Access access = access(clientName, checkId, false);
        RequiredRatings required = requiredRatings(access);
        List<UnitView> units = new ArrayList<>();
        int rated = 0;
        int recorded = 0;
        int missing = 0;
        int reasonedItems = 0;
        int notRatedRatings = 0;
        List<MissingRating> missingRatings = new ArrayList<>();
        List<String> excludedUnitNames = new ArrayList<>();
        List<String> unitNames = required.ratings().stream().map(RequiredRatings.RequiredRating::unitUnderTest).distinct()
                .sorted(NaturalNameOrder.comparator()).toList();
        for (var unit : unitNames) {
            UnitView unitView = unit(access, required, unit);
            units.add(unitView);
            if (unitView.reason() != null) excludedUnitNames.add(unit);
            for (var view : unitView.items()) {
                String item = view.checkElementType();
                if (view.reason() != null && view.ratings().stream().anyMatch(rating -> "ITEM".equals(rating.reasonLevel()))) {
                    reasonedItems++;
                }
                for (var rating : view.ratings()) {
                    if (rating.value() != null) recorded++;
                    if (rating.state().equals("RATED") || rating.state().equals("REASONED")) rated++;
                    if ("RATING".equals(rating.reasonLevel())) notRatedRatings++;
                    if (rating.state().equals("MISSING")) {
                        missing++;
                        missingRatings.add(new MissingRating(unit, item, rating.qualityElementType()));
                    }
                }
            }
        }
        return new View(access.check(), access.client().role(), units,
                new Summary(required.ratings().size(), rated, recorded, missing, reasonedItems,
                        notRatedRatings, excludedUnitNames.size(), excludedUnitNames, missingRatings));
    }

    private UnitView unit(Access access, RequiredRatings required, String unit) {
        Map<String, List<RequiredRatings.RequiredRating>> byItem = new LinkedHashMap<>();
        required.ratings().stream().filter(rating -> rating.unitUnderTest().equals(unit))
                .forEach(rating -> byItem.computeIfAbsent(rating.checkElementType(), ignored -> new ArrayList<>()).add(rating));
        // Order of the items within a unit: level of the frozen version first, then natural name (see ItemOrder).
        List<ItemView> itemViews = byItem.entrySet().stream()
                .sorted((left, right) -> ItemOrder.compare(left.getValue().getFirst().level(), left.getKey(),
                        right.getValue().getFirst().level(), right.getKey()))
                .map(entry -> item(access, required, unit, entry.getKey())).toList();
        return unit(access, required, unit, itemViews);
    }

    private UnitView unit(Access access, RequiredRatings required, String unit, List<ItemView> itemViews) {
        var firstRating = required.ratings().stream().filter(rating -> rating.unitUnderTest().equals(unit)).findFirst().orElseThrow();
        CheckEntryKey key = resolve(access, unit, firstRating.checkElementType(), firstRating.qualityElementType());
        String reason = entries.find(access.scope(), access.id(), key.unitId(), key.assignmentId()).unitReason();
        return new UnitView(unit, firstRating.category(), reason, itemViews);
    }

    private ItemView item(Access access, String unit, String item) {
        RequiredRatings required = requiredRatings(access);
        return item(access, required, unit, item);
    }

    private ItemView item(Access access, RequiredRatings required, String unit, String item) {
        List<RequiredRatings.RequiredRating> ratings = required.ratings().stream()
                .filter(rating -> rating.unitUnderTest().equals(unit) && rating.checkElementType().equals(item))
                .sorted((left, right) -> NaturalNameOrder.compare(left.qualityElementType(), right.qualityElementType())).toList();
        if (ratings.isEmpty()) throw new CheckItemNotFoundException();
        CheckEntryKey itemKey = resolve(access, unit, item, ratings.getFirst().qualityElementType());
        CheckEntry itemEntry = entries.find(access.scope(), access.id(), itemKey.unitId(), itemKey.assignmentId());
        List<RatingView> ratingViews = new ArrayList<>();
        for (var rating : ratings) {
            CheckEntryKey key = resolve(access, unit, item, rating.qualityElementType());
            CheckEntry entry = entries.find(access.scope(), access.id(), key.unitId(), key.assignmentId());
            String state = RatingStates.state(entry, key.qualityId());
            String reason = RatingStates.reason(entry, key.qualityId());
            if (reason == null && state.equals("REASONED")) reason = itemEntry.reason();
            String reasonLevel = RatingStates.reasonLevel(entry, key.qualityId());
            // Under a higher level (ITEM/UNIT) the row has no text of its own to show.
            String comment = reasonLevel == null || "RATING".equals(reasonLevel) ? RatingStates.comment(entry, key.qualityId()) : null;
            ratingViews.add(new RatingView(rating.qualityElementType(), entry.ratings().get(key.qualityId()), state,
                    reason, reasonLevel, comment));
        }
        return new ItemView(item, ratings.getFirst().unit(), ratings.getFirst().defaultQuantity(), itemEntry.quantity(),
                itemEntry.reason(), ratingViews);
    }

    private CheckEntryKey resolve(Access access, String unit, String item, String quality) {
        // Check visibility and completion have already been checked before any structure lookup.
        return entries.resolve(access.scope(), access.id(), unit, item, quality);
    }

    private void requireRequiredItem(Access access, String unit, String item, String quality) {
        RequiredRatings required = RequiredRatings.compute(source.load(access.client().id(), access.id(), access.scope().owner()));
        requireRequiredItem(required, unit, item, quality);
    }

    private static void requireRequiredItem(RequiredRatings required, String unit, String item, String quality) {
        boolean found = required.ratings().stream().anyMatch(rating -> rating.unitUnderTest().equals(unit)
                && rating.checkElementType().equals(item)
                && (quality == null || rating.qualityElementType().equals(quality)));
        if (!found) throw new de.oopexpert.checkit.domain.check.CheckItemNotFoundException();
    }

    private RequiredRatings requiredRatings(Access access) {
        return RequiredRatings.compute(source.load(access.client().id(), access.id(), access.scope().owner()));
    }

    private static void requireUnit(RequiredRatings required, String unit) {
        boolean found = required.ratings().stream().anyMatch(rating -> rating.unitUnderTest().equals(unit));
        if (!found) throw new CheckItemNotFoundException();
    }

    private Access access(String clientName, String rawCheckId, boolean writing) {
        ClientRef client = contexts.forInspector(clientName);
        UUID id = parseId(rawCheckId);
        String actor = authentication.currentUser().username();
        CheckScope scope = new CheckScope(client.id(), client.role() == ClientRole.MANAGER ? null : actor);
        Check check = checks.find(scope, id).orElseThrow(() -> new NotFoundException(ErrorCodes.CHECK_NOT_FOUND));
        if (writing && check.state() == CheckState.COMPLETED) throw new CheckCompletedException();
        return new Access(client, id, scope, check);
    }

    private static UUID parseId(String raw) {
        try {
            UUID id = UUID.fromString(raw);
            if (!id.toString().equalsIgnoreCase(raw)) throw new IllegalArgumentException();
            return id;
        } catch (RuntimeException invalid) { throw new NotFoundException(ErrorCodes.CHECK_NOT_FOUND); }
    }

    private static BigDecimal decimal(Number number, String field) {
        if (number == null) return null;
        try {
            if ((number instanceof Double doubleValue && !Double.isFinite(doubleValue))
                    || (number instanceof Float floatValue && !Float.isFinite(floatValue))) throw new NumberFormatException();
            return number instanceof BigDecimal decimal ? decimal : new BigDecimal(number.toString());
        } catch (NumberFormatException invalid) {
            throw new ValidationException(List.of(new FieldError(field, ErrorCodes.VALUE_NOT_A_NUMBER)));
        }
    }

    private record Access(ClientRef client, UUID id, CheckScope scope, Check check) { }
    public record View(Check check, ClientRole role, List<UnitView> units, Summary summary) { public View { units = List.copyOf(units); } }
    public record UnitView(String name, String category, String reason, List<ItemView> items) { public UnitView { items = List.copyOf(items); } }
    public record ItemView(String checkElementType, String unit, BigDecimal defaultQuantity, BigDecimal quantity,
            String reason, List<RatingView> ratings) { public ItemView { ratings = List.copyOf(ratings); } }
    public record RatingView(String qualityElementType, BigDecimal value, String state, String reason, String reasonLevel,
            String comment) { }
    public record MissingRating(String unit, String checkElementType, String qualityElementType) { }
    public record Summary(int total, int rated, int recorded, int missing, int reasonedItems,
            int notRatedRatings, int excludedUnits, List<String> excludedUnitNames, List<MissingRating> missingRatings) {
        public Summary { excludedUnitNames = List.copyOf(excludedUnitNames); missingRatings = List.copyOf(missingRatings); }
    }
}
