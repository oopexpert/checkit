package de.oopexpert.checkit.domain.schema;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.Map;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.Validation;

class LevelTest {
    @Test
    void acceptsOneToTenOnly() {
        for (int value = 1; value <= 10; value++) {
            Validation validation = new Validation();
            assertEquals(new Level(value), Level.from(value, validation));
            assertFalse(validation.hasErrors(), String.valueOf(value));
        }
        for (Number invalid : new Number[] {0, 11, -1, 2.5d, Double.NaN, new BigDecimal("5.5"),
                BigInteger.valueOf(Integer.MAX_VALUE).add(BigInteger.ONE)}) {
            Validation validation = new Validation();
            assertNull(Level.from(invalid, validation), String.valueOf(invalid));
            FieldError error = validation.errors().getFirst();
            assertEquals("level", error.field());
            assertEquals("LEVEL_OUT_OF_RANGE", error.code());
            assertEquals(Map.of("min", 1, "max", 10), error.params());
        }
    }

    @Test
    void reportsMissingLevelAsRequired() {
        Validation validation = new Validation();
        assertNull(Level.from(null, validation));
        assertEquals(new FieldError("level", "LEVEL_REQUIRED"), validation.errors().getFirst());
    }

    @Test
    void standardLevelIsFiveAndRehydrateDoesNotValidate() {
        assertEquals(5, Level.standard().value());
        assertEquals(5, Level.DEFAULT);
        assertEquals(new Level(11), Level.rehydrate(11));
    }
}