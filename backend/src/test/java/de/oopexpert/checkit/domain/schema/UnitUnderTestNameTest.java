package de.oopexpert.checkit.domain.schema;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.shared.ValidationException;

class UnitUnderTestNameTest {
    @Test void sharesSchemaNameRulesAndReservesAddressSegments() {
        assertEquals("Café", UnitUnderTestName.from("Cafe\u0301").value());
        assertEquals("café", UnitUnderTestName.from("CAFÉ").key());
        for (String value : new String[] { null, " ", "x".repeat(101), "a/b", "a\\b", "new", ".", ".." }) {
            var failure = assertThrows(ValidationException.class, () -> UnitUnderTestName.from(value));
            assertTrue(failure.fieldErrors().stream().anyMatch(error -> error.field().equals("name")));
        }
    }
}
