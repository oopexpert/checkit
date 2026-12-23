package de.oopexpert.checkit.domain.check;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.Test;

class RatingStatesTest {
    private static final BigDecimal THREE = new BigDecimal("3");

    @Test
    void commentWithoutValueIsMissingNotReasoned() {
        CheckEntry commentOnly = new CheckEntry(THREE, null, Map.of(), Map.of(), Map.of(4L, "Spiegel gesprungen"), null);

        assertEquals("MISSING", RatingStates.state(commentOnly, 4), "der Zustand wird nie aus dem Kommentar abgeleitet");
        assertNull(RatingStates.reasonLevel(commentOnly, 4));
        assertNull(RatingStates.reason(commentOnly, 4), "ein Kommentar ist keine wirksame Begründung");
        assertEquals("Spiegel gesprungen", RatingStates.comment(commentOnly, 4));
        assertEquals("MISSING", RatingStates.state(commentOnly, 5));
        assertNull(RatingStates.comment(commentOnly, 5));
    }

    @Test
    void valueWithCommentIsRatedAndKeepsItsText() {
        CheckEntry both = new CheckEntry(THREE, null, Map.of(4L, BigDecimal.ONE), Map.of(), Map.of(4L, "Kommentar"), null);

        assertEquals("RATED", RatingStates.state(both, 4));
        assertNull(RatingStates.reasonLevel(both, 4));
        assertNull(RatingStates.reason(both, 4));
        assertEquals("Kommentar", RatingStates.comment(both, 4));
    }

    @Test
    void explicitNotRatedIsReasonedAndItsTextIsTheRowText() {
        CheckEntry notRated = new CheckEntry(THREE, null, Map.of(), Map.of(4L, "nicht erreichbar"), Map.of(5L, "anderes Merkmal"), null);

        assertEquals("REASONED", RatingStates.state(notRated, 4));
        assertEquals("RATING", RatingStates.reasonLevel(notRated, 4));
        assertEquals("nicht erreichbar", RatingStates.reason(notRated, 4));
        assertEquals("nicht erreichbar", RatingStates.comment(notRated, 4));
        assertEquals("MISSING", RatingStates.state(notRated, 5), "Kommentar eines anderen Qualitätsmerkmals ändert dessen Zustand nicht");
    }

    @Test
    void higherLevelsDecideStateAndReasonButNotTheRowText() {
        CheckEntry itemLevel = new CheckEntry(null, "Prüfmerkmal-Grund", Map.of(), Map.of(), Map.of(4L, "Kommentar"), null);
        CheckEntry unitLevel = new CheckEntry(null, null, Map.of(), Map.of(), Map.of(4L, "Kommentar"), "Prüfobjekt-Grund");

        assertEquals("ITEM", RatingStates.reasonLevel(itemLevel, 4));
        assertEquals("Prüfmerkmal-Grund", RatingStates.reason(itemLevel, 4));
        assertEquals("UNIT", RatingStates.reasonLevel(unitLevel, 4));
        assertEquals("Prüfobjekt-Grund", RatingStates.reason(unitLevel, 4));
        assertEquals("REASONED", RatingStates.state(unitLevel, 4));
    }
}
