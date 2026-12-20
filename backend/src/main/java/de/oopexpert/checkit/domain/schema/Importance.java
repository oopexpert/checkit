package de.oopexpert.checkit.domain.schema;

import java.util.Map;
import de.oopexpert.checkit.domain.shared.Validation;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public record Importance(int value) {
    public static final int MIN = 1;
    public static final int MAX = 10;

    public static Importance from(Number raw, Validation validation) {
        if (raw == null) {
            validation.add("importance", ErrorCodes.IMPORTANCE_REQUIRED);
            return null;
        }
        java.math.BigInteger integer = WholeNumbers.integralValue(raw);
        if (integer != null && integer.compareTo(java.math.BigInteger.valueOf(MIN)) >= 0
                && integer.compareTo(java.math.BigInteger.valueOf(MAX)) <= 0) {
            return new Importance(integer.intValueExact());
        }
        validation.add("importance", ErrorCodes.IMPORTANCE_OUT_OF_RANGE, Map.of("min", MIN, "max", MAX));
        return null;
    }

    public static Importance rehydrate(int value) {
        return new Importance(value);
    }

}
