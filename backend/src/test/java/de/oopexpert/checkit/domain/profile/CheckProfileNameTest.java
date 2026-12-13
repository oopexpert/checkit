package de.oopexpert.checkit.domain.profile;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.shared.ValidationException;

class CheckProfileNameTest {
    @Test
    void normalizesUnicodeAndCaseInsensitiveLookupKey() {
        CheckProfileName name = CheckProfileName.from("  Cafe\u0301 STANDARD  ");
        assertEquals("Café STANDARD", name.value());
        assertEquals("café standard", name.key());
        assertEquals(name.key(), CheckProfileName.from("café standard").key());
    }

    @Test
    void appliesSchemaNameRulesAndReservesNew() {
        assertFieldCode(null, "NAME_REQUIRED");
        assertFieldCode(" \u00a0 ", "NAME_REQUIRED");
        assertFieldCode("x".repeat(101), "NAME_TOO_LONG");
        assertFieldCode("a/b", "NAME_INVALID");
        assertFieldCode("a\\b", "NAME_INVALID");
        assertFieldCode("a\u0001b", "NAME_INVALID");
        assertFieldCode(" New ", "NAME_RESERVED");
        assertEquals(100, CheckProfileName.from("x".repeat(100)).value().length());
    }

    private static void assertFieldCode(String raw, String code) {
        ValidationException error = assertThrows(ValidationException.class, () -> CheckProfileName.from(raw));
        assertTrue(error.fieldErrors().stream().anyMatch(field -> field.code().equals(code)), code);
    }
}
