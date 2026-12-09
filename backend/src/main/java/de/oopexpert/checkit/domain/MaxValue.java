package de.oopexpert.checkit.domain;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.Map;

public record MaxValue(BigDecimal value) {
    /** Exclusive lower bound: the value must be greater than MIN. */
    public static final int MIN = 0;
    public static final int MAX = 1_000_000;
    public static final int MAX_DECIMALS = 6;

    public MaxValue {
        value = normalize(value);
    }

    public static MaxValue from(Number raw, Validation validation) {
        if (raw == null) return new MaxValue(null);
        BigDecimal number = decimalValue(raw);
        if (number != null) {
            BigDecimal stripped = number.stripTrailingZeros();
            if (stripped.signum() > 0 && stripped.compareTo(BigDecimal.valueOf(MAX)) <= 0
                    && Math.max(stripped.scale(), 0) <= MAX_DECIMALS) {
                return new MaxValue(stripped);
            }
        }
        validation.add("maxValue", "MAX_VALUE_OUT_OF_RANGE",
                Map.of("min", MIN, "max", MAX, "maxDecimals", MAX_DECIMALS));
        return null;
    }

    public static MaxValue rehydrate(Number value) {
        return value == null ? new MaxValue(null) : new MaxValue(decimalValue(value));
    }

    private static BigDecimal normalize(BigDecimal value) {
        if (value == null) return null;
        BigDecimal normalized = value.stripTrailingZeros();
        return normalized.scale() < 0 ? normalized.setScale(0) : normalized;
    }

    private static BigDecimal decimalValue(Number value) {
        if (value instanceof BigDecimal decimal) return decimal;
        if (value instanceof BigInteger integer) return new BigDecimal(integer);
        if (value instanceof Byte || value instanceof Short || value instanceof Integer || value instanceof Long) {
            return BigDecimal.valueOf(value.longValue());
        }
        if (value instanceof Double number && !Double.isFinite(number)) return null;
        if (value instanceof Float number && !Float.isFinite(number)) return null;
        try { return new BigDecimal(value.toString()); }
        catch (NumberFormatException invalid) { return null; }
    }
}
