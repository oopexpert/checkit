package de.oopexpert.checkit.domain.profile;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.shared.ValidationException;

class QualityElementTypeNameTest {
    @Test
    void normalizesUnicodeAndCreatesCaseInsensitiveLookupKey() {
        QualityElementTypeName name = QualityElementTypeName.from("  Cafe\u0301 BÜRO  ");
        assertEquals("Café BÜRO", name.value());
        assertEquals("café büro", name.key());
        assertEquals(name.key(), QualityElementTypeName.from("café büro").key());
    }

    @Test
    void appliesSchemaNameRulesWithoutReservedNames() {
        assertFieldCode(null, "NAME_REQUIRED");
        assertFieldCode(" \u00a0 ", "NAME_REQUIRED");
        assertFieldCode("x".repeat(101), "NAME_TOO_LONG");
        assertFieldCode("a/b", "NAME_INVALID");
        assertFieldCode("a\\b", "NAME_INVALID");
        assertFieldCode("a\u0001b", "NAME_INVALID");
        assertEquals("new", QualityElementTypeName.from("new").value());
        assertEquals(100, QualityElementTypeName.from("x".repeat(100)).value().length());
    }

    private static void assertFieldCode(String raw, String code) {
        ValidationException error = assertThrows(ValidationException.class, () -> QualityElementTypeName.from(raw));
        assertTrue(error.fieldErrors().stream().anyMatch(field -> field.code().equals(code)), code);
    }
}
