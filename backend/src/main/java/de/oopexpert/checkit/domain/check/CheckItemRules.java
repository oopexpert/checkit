package de.oopexpert.checkit.domain.check;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.HashMap;
import java.util.Map;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

/** Pure validation and state transitions for a recorded check item. */
public final class CheckItemRules {
    private static final BigDecimal MAX = BigDecimal.valueOf(1_000_000);

    private CheckItemRules() { }

    public static CheckEntry setQuantity(CheckEntry current, Number raw) {
        BigDecimal quantity = decimal(raw, "quantity");
        requireUnitIncluded(current);
        requireItemRated(current);
        if (quantity != null && quantity.signum() == 0) invalid("quantity", ErrorCodes.QUANTITY_MUST_BE_POSITIVE);
        if (quantity != null && quantity.compareTo(MAX) > 0) invalid("quantity", ErrorCodes.QUANTITY_TOO_LARGE);
        BigDecimal highest = current.ratings().values().stream().max(BigDecimal::compareTo).orElse(BigDecimal.ZERO);
        if (quantity == null && !current.ratings().isEmpty() || quantity != null && quantity.compareTo(highest) < 0) {
            invalid("quantity", ErrorCodes.QUANTITY_BELOW_VALUES);
        }
        return new CheckEntry(quantity, current.reason(), current.ratings(), current.notRated(), current.comments(),
                current.unitReason());
    }

    public static CheckEntry setRating(CheckEntry current, long qualityId, Number raw) {
        BigDecimal value = decimal(raw, "value");
        requireUnitIncluded(current);
        requireItemRated(current);
        if (value == null) {
            Map<Long, BigDecimal> ratings = new HashMap<>(current.ratings());
            ratings.remove(qualityId);
            return new CheckEntry(current.quantity(), current.reason(), ratings, current.notRated(), current.comments(),
                    current.unitReason());
        }
        if (current.quantity() == null) invalid("quantity", ErrorCodes.QUANTITY_REQUIRED);
        if (value.compareTo(current.quantity()) > 0) invalid("value", ErrorCodes.VALUE_ABOVE_QUANTITY);
        Map<Long, BigDecimal> ratings = new HashMap<>(current.ratings());
        Map<Long, String> notRated = new HashMap<>(current.notRated());
        Map<Long, String> comments = new HashMap<>(current.comments());
        ratings.put(qualityId, value);
        String keptText = notRated.remove(qualityId);
        if (keptText != null) comments.put(qualityId, keptText);
        return new CheckEntry(current.quantity(), current.reason(), ratings, notRated, comments, current.unitReason());
    }

    public static CheckEntry setReason(CheckEntry current, String reason) {
        requireUnitIncluded(current);
        String normalized = normalizeReason(reason);
        if (normalized == null) {
            return new CheckEntry(current.quantity(), null, current.ratings(), current.notRated(), current.comments(),
                    current.unitReason());
        }
        return new CheckEntry(null, normalized, Map.of(), Map.of(), Map.of(), current.unitReason());
    }

    /**
     * Sets the complete note state of one row: either "not rated" with a required justification or "rated" with an
     * optional comment. The text survives a switch between both states; a value is removed only by "not rated".
     */
    public static CheckEntry setRatingNote(CheckEntry current, long qualityId, boolean notRated, String comment) {
        String text = normalizeComment(comment);
        if (notRated && text == null) invalid("comment", ErrorCodes.REASON_REQUIRED);
        requireUnitIncluded(current);
        requireItemRated(current);
        Map<Long, BigDecimal> ratings = new HashMap<>(current.ratings());
        Map<Long, String> notRatedTexts = new HashMap<>(current.notRated());
        Map<Long, String> comments = new HashMap<>(current.comments());
        if (notRated) {
            ratings.remove(qualityId);
            comments.remove(qualityId);
            notRatedTexts.put(qualityId, text);
        } else {
            notRatedTexts.remove(qualityId);
            if (text == null) comments.remove(qualityId);
            else comments.put(qualityId, text);
        }
        return new CheckEntry(current.quantity(), current.reason(), ratings, notRatedTexts, comments, current.unitReason());
    }

    /** Trims a row comment; blank means "no comment" (null). */
    public static String normalizeComment(String comment) {
        if (comment == null) return null;
        String normalized = comment.trim();
        if (normalized.isEmpty()) return null;
        if (normalized.length() > 500) invalid("comment", ErrorCodes.REASON_TOO_LONG);
        return normalized;
    }

    public static String normalizeReason(String reason) {
        if (reason == null) return null;
        String normalized = reason.trim();
        if (normalized.isEmpty()) invalid("reason", ErrorCodes.REASON_REQUIRED);
        if (normalized.length() > 500) invalid("reason", ErrorCodes.REASON_TOO_LONG);
        return normalized;
    }

    private static void requireItemRated(CheckEntry current) {
        if (current.reason() != null) throw new ItemNotRatedException();
    }

    private static void requireUnitIncluded(CheckEntry current) {
        if (current.unitReason() != null) throw new UnitExcludedException();
    }

    public static String normalizeRatingReason(String reason) {
        if (reason == null) return null;
        String normalized = reason.trim();
        if (normalized.isEmpty()) invalid("reason", ErrorCodes.REASON_REQUIRED);
        if (normalized.length() > 500) invalid("reason", ErrorCodes.REASON_TOO_LONG);
        return normalized;
    }

    private static BigDecimal decimal(Number raw, String field) {
        if (raw == null) return null;
        BigDecimal value = null;
        try {
            if (raw instanceof BigDecimal decimal) value = decimal;
            else if (raw instanceof BigInteger integer) value = new BigDecimal(integer);
            else if (raw instanceof Byte || raw instanceof Short || raw instanceof Integer || raw instanceof Long) value = BigDecimal.valueOf(raw.longValue());
            else if (raw instanceof Double number && !Double.isFinite(number)) invalid(field, ErrorCodes.VALUE_NOT_A_NUMBER);
            else if (raw instanceof Float number && !Float.isFinite(number)) invalid(field, ErrorCodes.VALUE_NOT_A_NUMBER);
            else value = new BigDecimal(raw.toString());
        } catch (NumberFormatException invalidNumber) { invalid(field, ErrorCodes.VALUE_NOT_A_NUMBER); return null; }
        BigDecimal normalized = value.stripTrailingZeros();
        if (normalized.signum() < 0) invalid(field, field.equals("quantity") ? ErrorCodes.QUANTITY_NEGATIVE : ErrorCodes.VALUE_NEGATIVE);
        if (Math.max(0, normalized.scale()) > 6) invalid(field, ErrorCodes.TOO_MANY_DECIMALS);
        return normalized;
    }

    private static void invalid(String field, String code) {
        throw new ValidationException(java.util.List.of(new FieldError(field, code)));
    }
}
