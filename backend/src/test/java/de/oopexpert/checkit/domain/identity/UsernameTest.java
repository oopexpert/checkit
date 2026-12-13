package de.oopexpert.checkit.domain.identity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.shared.ValidationException;

class UsernameTest {
    @Test void trimsAndNormalizesToLowercase() { assertEquals("anna.test", new Username(" Anna.Test ").value()); }
    @Test void rejectsReservedNameAndInvalidCharacters() {
        assertThrows(ValidationException.class, () -> new Username("new"));
        assertThrows(ValidationException.class, () -> new Username("ab!"));
    }
    @Test void reportsLengthBoundaries() {
        assertEquals("USERNAME_TOO_SHORT", assertThrows(ValidationException.class, () -> new Username("ab")).fieldErrors().get(0).code());
        assertEquals("USERNAME_TOO_LONG", assertThrows(ValidationException.class, () -> new Username("a".repeat(31))).fieldErrors().get(0).code());
    }
}
