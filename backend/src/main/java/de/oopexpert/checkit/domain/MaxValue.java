package de.oopexpert.checkit.domain;

import java.util.Map;

public record MaxValue(Integer value) {
    public static final int MIN = 1;
    public static final int MAX = 1_000_000;

    public static MaxValue from(Number raw, Validation validation) {
        if (raw == null) return new MaxValue(null);
        var integer = WholeNumbers.integralValue(raw);
        if (integer != null && integer.compareTo(java.math.BigInteger.valueOf(MIN)) >= 0
                && integer.compareTo(java.math.BigInteger.valueOf(MAX)) <= 0) {
            return new MaxValue(integer.intValueExact());
        }
        validation.add("maxValue", "MAX_VALUE_OUT_OF_RANGE", Map.of("min", MIN, "max", MAX));
        return null;
    }

    public static MaxValue rehydrate(Integer value) {
        return new MaxValue(value);
    }
}
