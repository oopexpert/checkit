package de.oopexpert.checkit.domain.check;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.HashMap;
import java.util.Map;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ValidationException;

/** Pure validation and state transitions for a recorded check item. */
public final class CheckItemRules {
    private static final BigDecimal MAX = BigDecimal.valueOf(1_000_000);

    private CheckItemRules() { }

    public static CheckEntry setQuantity(CheckEntry current, Number raw) {
        BigDecimal quantity = decimal(raw, "quantity");
        requireUnitIncluded(current);
        requireItemRated(current);
        if (quantity != null && quantity.compareTo(MAX) > 0) invalid("quantity", "QUANTITY_TOO_LARGE");
        BigDecimal highest = current.ratings().values().stream().max(BigDecimal::compareTo).orElse(BigDecimal.ZERO);
        if (quantity == null && !current.ratings().isEmpty() || quantity != null && quantity.compareTo(highest) < 0) {
            invalid("quantity", "QUANTITY_BELOW_VALUES");
        }
        Map<Long, BigDecimal> ratings = new HashMap<>(current.ratings());
        if (quantity != null && quantity.signum() == 0) ratings.values().removeIf(value -> value.signum() == 0);
        return new CheckEntry(quantity, current.reason(), ratings, current.notRated(), current.unitReason());
    }

    public static CheckEntry setRating(CheckEntry current, long qualityId, Number raw) {
        BigDecimal value = decimal(raw, "value");
        requireUnitIncluded(current);
        requireItemRated(current);
        if (value == null) {
            Map<Long, BigDecimal> ratings = new HashMap<>(current.ratings());
            ratings.remove(qualityId);
            return new CheckEntry(current.quantity(), current.reason(), ratings, current.notRated(), current.unitReason());
        }
        if (current.quantity() == null) invalid("quantity", "QUANTITY_REQUIRED");
        if (value.compareTo(current.quantity()) > 0) invalid("value", "VALUE_ABOVE_QUANTITY");
        Map<Long, BigDecimal> ratings = new HashMap<>(current.ratings());
        Map<Long, String> notRated = new HashMap<>(current.notRated());
        if (current.quantity().signum() != 0 || value.signum() != 0) {
            ratings.put(qualityId, value);
            notRated.remove(qualityId);
        } else {
            ratings.remove(qualityId);
        }
        return new CheckEntry(current.quantity(), current.reason(), ratings, notRated, current.unitReason());
    }

    public static CheckEntry setReason(CheckEntry current, String reason) {
        requireUnitIncluded(current);
        String normalized = normalizeReason(reason);
        if (normalized == null) return new CheckEntry(current.quantity(), null, current.ratings(), current.notRated(), current.unitReason());
        return new CheckEntry(null, normalized, Map.of(), Map.of(), current.unitReason());
    }

    public static CheckEntry setRatingReason(CheckEntry current, long qualityId, String reason) {
        String normalized = normalizeRatingReason(reason);
        requireUnitIncluded(current);
        requireItemRated(current);
        Map<Long, BigDecimal> ratings = new HashMap<>(current.ratings());
        Map<Long, String> notRated = new HashMap<>(current.notRated());
        if (normalized == null) {
            notRated.remove(qualityId);
        } else {
            ratings.remove(qualityId);
            notRated.put(qualityId, normalized);
        }
        return new CheckEntry(current.quantity(), current.reason(), ratings, notRated, current.unitReason());
    }

    public static String normalizeReason(String reason) {
        if (reason == null) return null;
        String normalized = reason.trim();
        if (normalized.isEmpty()) invalid("reason", "REASON_REQUIRED");
        if (normalized.length() > 500) invalid("reason", "REASON_TOO_LONG");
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
        if (normalized.isEmpty()) invalid("reason", "REASON_REQUIRED");
        if (normalized.length() > 500) invalid("reason", "REASON_TOO_LONG");
        return normalized;
    }

    private static BigDecimal decimal(Number raw, String field) {
        if (raw == null) return null;
        BigDecimal value = null;
        try {
            if (raw instanceof BigDecimal decimal) value = decimal;
            else if (raw instanceof BigInteger integer) value = new BigDecimal(integer);
            else if (raw instanceof Byte || raw instanceof Short || raw instanceof Integer || raw instanceof Long) value = BigDecimal.valueOf(raw.longValue());
            else if (raw instanceof Double number && !Double.isFinite(number)) invalid(field, "VALUE_NOT_A_NUMBER");
            else if (raw instanceof Float number && !Float.isFinite(number)) invalid(field, "VALUE_NOT_A_NUMBER");
            else value = new BigDecimal(raw.toString());
        } catch (NumberFormatException invalidNumber) { invalid(field, "VALUE_NOT_A_NUMBER"); return null; }
        BigDecimal normalized = value.stripTrailingZeros();
        if (normalized.signum() < 0) invalid(field, field.equals("quantity") ? "QUANTITY_NEGATIVE" : "VALUE_NEGATIVE");
        if (Math.max(0, normalized.scale()) > 6) invalid(field, "TOO_MANY_DECIMALS");
        return normalized;
    }

    private static void invalid(String field, String code) {
        throw new ValidationException(java.util.List.of(new FieldError(field, code)));
    }
}
