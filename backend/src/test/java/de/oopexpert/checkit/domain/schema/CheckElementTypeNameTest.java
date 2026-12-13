package de.oopexpert.checkit.domain.schema;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.shared.ValidationException;

class CheckElementTypeNameTest {
    @Test void sharesNameRulesAndReservesPathSegments() {
        assertEquals("büro", CheckElementTypeName.from(" Büro ").key());
        for (String invalid : new String[] { null, "", "  ", "x".repeat(101), "a/b", "new", ".", ".." })
            assertThrows(ValidationException.class, () -> CheckElementTypeName.from(invalid));
    }
}
