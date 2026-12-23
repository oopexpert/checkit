package de.oopexpert.checkit.domain.check;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class CheckEntryTest {
    @Test
    void notRatedRowNeverHasAValueOrAComment() {
        assertThrows(IllegalArgumentException.class,
                () -> new CheckEntry(null, null, Map.of(4L, BigDecimal.ONE), Map.of(4L, "Grund"), Map.of(), null));
        assertThrows(IllegalArgumentException.class,
                () -> new CheckEntry(null, null, Map.of(), Map.of(4L, "Grund"), Map.of(4L, "Kommentar"), null));
    }

    @Test
    void valueAndCommentMayShareARowAndOtherRowsAreIndependent() {
        CheckEntry entry = new CheckEntry(null, null, Map.of(4L, BigDecimal.ONE), Map.of(5L, "Grund"),
                Map.of(4L, "Kommentar", 6L, "nur Kommentar"), null);

        assertEquals(Map.of(4L, "Kommentar", 6L, "nur Kommentar"), entry.comments());
        assertEquals(Map.of(5L, "Grund"), entry.notRated());
    }

    @Test
    void convenienceConstructorsStartWithoutComments() {
        assertTrue(new CheckEntry(null, null, Map.of()).comments().isEmpty());
        assertTrue(new CheckEntry(null, null, Map.of(), Map.of(4L, "Grund")).comments().isEmpty());
        CheckEntry withUnitReason = new CheckEntry(null, null, Map.of(), Map.of(), "Prüfobjekt");
        assertTrue(withUnitReason.comments().isEmpty());
        assertEquals("Prüfobjekt", withUnitReason.unitReason());
    }

    @Test
    void commentsAreCopiedAndCountForEmptiness() {
        var source = new HashMap<Long, String>();
        source.put(4L, "Kommentar");
        CheckEntry entry = new CheckEntry(null, null, null, null, source, null);
        source.put(5L, "später");

        assertEquals(Map.of(4L, "Kommentar"), entry.comments(), "die Map wird kopiert");
        assertFalse(entry.isEmpty(), "eine Zeile mit Kommentar ist nicht leer");
        assertTrue(new CheckEntry(null, null, null, null, null, null).isEmpty());
        assertThrows(UnsupportedOperationException.class, () -> entry.comments().put(6L, "x"));
    }
}
