package de.oopexpert.checkit.domain.client;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.shared.ValidationException;

class ClientNameTest {
    @Test void trimsNormalizesAndCreatesLocaleIndependentKey() {
        ClientName name = ClientName.from("  Cafe\u0301 ACME  ");
        assertEquals("Café ACME", name.value());
        assertEquals("café acme", name.key());
    }

    @Test void rejectsRequiredTooLongInvalidAndReservedNames() {
        assertFieldCode("", "NAME_REQUIRED");
        assertFieldCode("\u00a0\u3000", "NAME_REQUIRED");
        assertFieldCode("x".repeat(101), "NAME_TOO_LONG");
        assertFieldCode("a/b", "NAME_INVALID");
        assertFieldCode("a\\b", "NAME_INVALID");
        assertFieldCode("a\u0001b", "NAME_INVALID");
        assertFieldCode(" New ", "NAME_RESERVED");
        assertFieldCode("meine", "NAME_RESERVED");
        assertFieldCode(".", "NAME_RESERVED");
        assertFieldCode("..", "NAME_RESERVED");
        assertFieldCode("\u0001name\u0001", "NAME_INVALID");
    }

    @Test void acceptsExactlyOneHundredCodePointsAndCountsSupplementaryCharactersOnce() {
        ClientName name = ClientName.from("😀".repeat(100));
        assertEquals(100, name.value().codePointCount(0, name.value().length()));
        assertFieldCode("😀".repeat(101), "NAME_TOO_LONG");
    }

    @Test void canonicallyEquivalentNamesHaveTheSameDuplicateKey() {
        assertEquals(ClientName.from("Café").key(), ClientName.from("Cafe\u0301").key());
    }

    @Test void lookupKeyNormalizesPathNamesWithoutFormValidation() {
        assertEquals("café/name", ClientName.lookupKey("  Cafe\u0301/Name  "));
        assertEquals("", ClientName.lookupKey(null));
    }

    private static void assertFieldCode(String raw, String code) {
        ValidationException error = assertThrows(ValidationException.class, () -> ClientName.from(raw));
        assertTrue(error.fieldErrors().stream().anyMatch(field -> field.code().equals(code)), code);
    }
}
