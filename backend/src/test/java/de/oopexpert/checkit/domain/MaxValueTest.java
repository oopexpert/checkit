package de.oopexpert.checkit.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.math.BigInteger;
import java.util.Map;
import org.junit.jupiter.api.Test;

class MaxValueTest {
    @Test
    void acceptsOptionalWholeNumbersWithinInclusiveBounds() {
        assertEquals(new MaxValue(null), MaxValue.from(null, new Validation()));
        assertEquals(new MaxValue(1), MaxValue.from(1, new Validation()));
        assertEquals(new MaxValue(1_000_000), MaxValue.from(1_000_000L, new Validation()));
    }

    @Test
    void rejectsValuesThatAreNotWholeNumbersWithinBounds() {
        for (Number invalid : new Number[] {0, 1_000_001, -3, 2.5d, Double.NaN, BigInteger.valueOf(Integer.MAX_VALUE).add(BigInteger.ONE)}) {
            Validation validation = new Validation();
            assertNull(MaxValue.from(invalid, validation), String.valueOf(invalid));
            FieldError error = validation.errors().getFirst();
            assertEquals("maxValue", error.field());
            assertEquals("MAX_VALUE_OUT_OF_RANGE", error.code());
            assertEquals(Map.of("min", 1, "max", 1_000_000), error.params());
        }
    }
}
