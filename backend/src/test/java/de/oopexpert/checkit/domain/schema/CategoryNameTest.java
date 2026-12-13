package de.oopexpert.checkit.domain.schema;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.shared.ValidationException;

class CategoryNameTest {
    @Test void appliesSharedNameRulesAndUnicodeLookupKey() {
        CategoryName name = CategoryName.from("  Cafe\u0301 BÜRO  ");
        assertEquals("Café BÜRO", name.value());
        assertEquals("café büro", name.key());
        assertEquals(name.key(), CategoryName.from("café büro").key());
        assertEquals(ClientName.from("Café").key(), CategoryName.from("Cafe\u0301").key());
    }

    @Test void rejectsEachNameErrorAndReservesNewAndDotSegments() {
        assertFieldCode(null, "NAME_REQUIRED");
        assertFieldCode(" \u00a0 ", "NAME_REQUIRED");
        assertFieldCode("x".repeat(101), "NAME_TOO_LONG");
        assertFieldCode("a/b", "NAME_INVALID");
        assertFieldCode("a\\b", "NAME_INVALID");
        assertFieldCode("a\u0001b", "NAME_INVALID");
        assertFieldCode(" New ", "NAME_RESERVED");
        assertFieldCode(".", "NAME_RESERVED");
        assertFieldCode("..", "NAME_RESERVED");
        String hundred = "😀".repeat(100);
        assertEquals(100, CategoryName.from(hundred).value().codePointCount(0, hundred.length()));
    }

    private static void assertFieldCode(String raw, String code) {
        ValidationException error = assertThrows(ValidationException.class, () -> CategoryName.from(raw));
        assertTrue(error.fieldErrors().stream().anyMatch(field -> field.code().equals(code)), code);
    }
}
