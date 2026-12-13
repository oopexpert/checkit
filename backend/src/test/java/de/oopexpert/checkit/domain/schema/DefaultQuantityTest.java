package de.oopexpert.checkit.domain.schema;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.Map;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.Validation;

class DefaultQuantityTest {
    @Test
    void acceptsDecimalsNormalizesScaleAndKeepsOptionalValue() {
        assertEquals(new DefaultQuantity(null), DefaultQuantity.from(null, new Validation()));
        assertEquals(new BigDecimal("1"), DefaultQuantity.from(1, new Validation()).value());
        assertEquals(new BigDecimal("1000000"), DefaultQuantity.from(1_000_000L, new Validation()).value());
        assertNull(DefaultQuantity.from(Long.MAX_VALUE, new Validation()));
        assertEquals(new BigDecimal("12.5"), DefaultQuantity.from(new BigDecimal("12.50"), new Validation()).value());
        assertEquals(new BigDecimal("12"), DefaultQuantity.from(new BigDecimal("12.0"), new Validation()).value());
        assertEquals(new BigDecimal("10"), DefaultQuantity.from(new BigDecimal("1E+1"), new Validation()).value());
        for (String valid : new String[] {"0.000001", "12.125", "1000000.000000"}) {
            Validation validation = new Validation();
            assertEquals(expectedNormalized(valid), DefaultQuantity.from(new BigDecimal(valid), validation).value());
            assertEquals(0, validation.errors().size(), valid);
        }
    }

    @Test
    void rejectsValuesOutsideRangeOrWithTooManyDecimalPlaces() {
        for (Number invalid : new Number[] {0, 1_000_001, -3, Double.NaN, new BigDecimal("0"),
                new BigDecimal("1.0000001"), new BigDecimal("1000000.000001"), Long.MAX_VALUE,
                new BigInteger("9".repeat(100))}) {
            Validation validation = new Validation();
            assertNull(DefaultQuantity.from(invalid, validation), String.valueOf(invalid));
            FieldError error = validation.errors().getFirst();
            assertEquals("defaultQuantity", error.field());
            assertEquals("DEFAULT_QUANTITY_OUT_OF_RANGE", error.code());
            assertEquals(Map.of("min", 0, "max", 1_000_000, "maxDecimals", 6), error.params());
        }
    }

    private static BigDecimal expectedNormalized(String value) {
        BigDecimal normalized = new BigDecimal(value).stripTrailingZeros();
        return normalized.scale() < 0 ? normalized.setScale(0) : normalized;
    }
}
