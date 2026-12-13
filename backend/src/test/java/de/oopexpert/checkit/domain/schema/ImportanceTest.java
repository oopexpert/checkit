package de.oopexpert.checkit.domain.schema;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.math.BigInteger;
import java.util.Map;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.Validation;
import de.oopexpert.checkit.domain.shared.ValidationException;

class ImportanceTest {
    @Test
    void acceptsWholeValuesInInclusiveRangeAndRehydratesWithoutValidation() {
        for (int value : new int[] {1, 10}) {
            Validation validation = new Validation();
            assertEquals(new Importance(value), Importance.from(value, validation));
            assertEquals(false, validation.hasErrors());
        }
        assertEquals(new Importance(11), Importance.rehydrate(11));
    }

    @Test
    void reportsMissingAndOutOfRangeValuesWithBounds() {
        Validation missing = new Validation();
        assertNull(Importance.from(null, missing));
        assertEquals("IMPORTANCE_REQUIRED", missing.errors().getFirst().code());

        for (Number invalid : new Number[] {0, 11, -1, 2.5d, Double.NaN, BigInteger.valueOf(Integer.MAX_VALUE).add(BigInteger.ONE)}) {
            Validation validation = new Validation();
            assertNull(Importance.from(invalid, validation), String.valueOf(invalid));
            FieldError error = validation.errors().getFirst();
            assertEquals("importance", error.field());
            assertEquals("IMPORTANCE_OUT_OF_RANGE", error.code());
            assertEquals(Map.of("min", 1, "max", 10), error.params());
        }
    }

    @Test
    void validatesThroughSharedValidationAccumulator() {
        Validation validation = new Validation();
        Importance result = Importance.from(5L, validation);
        assertNotNull(result);
        assertEquals(5, result.value());
        Importance.from(0, validation);
        assertThrows(ValidationException.class, validation::throwIfInvalid);
    }
}
