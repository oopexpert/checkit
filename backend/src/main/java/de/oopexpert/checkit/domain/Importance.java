package de.oopexpert.checkit.domain;

import java.math.BigInteger;
import java.util.Map;

public record Importance(int value) {
    public static final int MIN = 1;
    public static final int MAX = 10;

    public static Importance from(Number raw, Validation validation) {
        if (raw == null) {
            validation.add("importance", "IMPORTANCE_REQUIRED");
            return null;
        }
        BigInteger integer = integralValue(raw);
        if (integer != null && integer.compareTo(BigInteger.valueOf(MIN)) >= 0
                && integer.compareTo(BigInteger.valueOf(MAX)) <= 0) {
            return new Importance(integer.intValueExact());
        }
        validation.add("importance", "IMPORTANCE_OUT_OF_RANGE", Map.of("min", MIN, "max", MAX));
        return null;
    }

    public static Importance rehydrate(int value) {
        return new Importance(value);
    }

    private static BigInteger integralValue(Number raw) {
        if (raw instanceof BigInteger bigInteger) return bigInteger;
        if (raw instanceof Byte || raw instanceof Short || raw instanceof Integer || raw instanceof Long) {
            return BigInteger.valueOf(raw.longValue());
        }
        return null;
    }
}
