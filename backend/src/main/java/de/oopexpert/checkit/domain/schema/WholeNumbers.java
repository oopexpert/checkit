package de.oopexpert.checkit.domain.schema;

import java.math.BigInteger;

final class WholeNumbers {
    private WholeNumbers() { }

    static BigInteger integralValue(Number raw) {
        if (raw instanceof BigInteger bigInteger) return bigInteger;
        if (raw instanceof Byte || raw instanceof Short || raw instanceof Integer || raw instanceof Long) {
            return BigInteger.valueOf(raw.longValue());
        }
        return null;
    }
}
