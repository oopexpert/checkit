package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.check.CheckEntry;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.check.CheckEntryKey;
import de.oopexpert.oopdi.annotation.Injectable;
import java.math.BigDecimal;
import java.util.UUID;
import java.util.Map;

/** Persistence contract for values recorded against a released check structure. Empty item state is represented by no persisted entry row. */
@Injectable(profiles = "port")
public class CheckEntryRepositoryPort {
    public CheckEntryRepositoryPort() { }

    /**
     * Stores the quantity of one item. A non-empty accepted quantity also becomes the default quantity of the check
     * element in the draft within the same transaction ({@code actor} is the user name recorded as creator of a row
     * created that way); a cleared quantity changes nothing there.
     */
    public CheckEntry putQuantity(CheckScope scope, UUID checkId, long unitId, long assignmentId, BigDecimal quantity, String actor) {
        throw new UnsupportedOperationException();
    }

    public CheckEntry putRating(CheckScope scope, UUID checkId, long unitId, long assignmentId, long qualityId, BigDecimal value) {
        throw new UnsupportedOperationException();
    }

    /** Sets the complete note state of one row; {@code comment} is already normalized (trimmed, null = none). */
    public CheckEntry putRatingNote(CheckScope scope, UUID checkId, long unitId, long assignmentId, long qualityId,
            boolean notRated, String comment) {
        throw new UnsupportedOperationException();
    }

    public CheckEntry putRatings(CheckScope scope, UUID checkId, long unitId, long assignmentId, Map<Long, BigDecimal> values) {
        throw new UnsupportedOperationException();
    }

    public CheckEntry putReason(CheckScope scope, UUID checkId, long unitId, long assignmentId, String reason) {
        throw new UnsupportedOperationException();
    }

    public CheckEntry putUnitReason(CheckScope scope, UUID checkId, long unitId, String reason) {
        throw new UnsupportedOperationException();
    }

    public long resolveUnit(CheckScope scope, UUID checkId, String unit) {
        throw new UnsupportedOperationException();
    }

    public CheckEntryKey resolve(CheckScope scope, UUID checkId, String unit, String item, String quality) {
        throw new UnsupportedOperationException();
    }

    public CheckEntry find(CheckScope scope, UUID checkId, long unitId, long assignmentId) {
        throw new UnsupportedOperationException();
    }
}
