package de.oopexpert.checkit.domain.schema;

import java.math.BigInteger;
import java.util.Map;
import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.domain.shared.Validation;

/** Order in which a categorized check element type is asked within a unit (low first). Not the importance. */
public record Level(int value) {
    public static final int MIN = 1;
    public static final int MAX = 10;
    public static final int DEFAULT = 5;

    public static Level from(Number raw, Validation validation) {
        if (raw == null) {
            validation.add("level", ErrorCodes.LEVEL_REQUIRED);
            return null;
        }
        BigInteger integer = WholeNumbers.integralValue(raw);
        if (integer != null && integer.compareTo(BigInteger.valueOf(MIN)) >= 0
                && integer.compareTo(BigInteger.valueOf(MAX)) <= 0) {
            return new Level(integer.intValueExact());
        }
        validation.add("level", ErrorCodes.LEVEL_OUT_OF_RANGE, Map.of("min", MIN, "max", MAX));
        return null;
    }

    public static Level standard() {
        return new Level(DEFAULT);
    }

    public static Level rehydrate(int value) {
        return new Level(value);
    }
}
