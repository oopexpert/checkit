package de.oopexpert.checkit.domain.identity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.shared.Validation;

class PasswordPolicyTest {
    private final PasswordPolicy policy = new PasswordPolicy();
    @Test void acceptsBoundaryLengths() {
        Validation validation = new Validation();
        policy.validate("a".repeat(8), "password", validation);
        policy.validate("a".repeat(128), "password", validation);
        assertFalse(validation.hasErrors());
    }
    @Test void rejectsBlankShortAndLongValuesWithStableCodes() {
        assertEquals("PASSWORD_REQUIRED", validate(" ").errors().getFirst().code());
        assertEquals("PASSWORD_TOO_SHORT", validate("short").errors().getFirst().code());
        assertEquals("PASSWORD_TOO_LONG", validate("a".repeat(129)).errors().getFirst().code());
    }
    private Validation validate(String value) {
        Validation result = new Validation();
        policy.validate(value, "password", result);
        assertTrue(result.hasErrors());
        return result;
    }
}
