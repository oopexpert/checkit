package de.oopexpert.checkit.domain.check;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.shared.ValidationException;

class CheckItemRulesTest {
    @Test
    void quantityAndRatingChangesRespectRangeAndClearSemantics() {
        CheckEntry empty = new CheckEntry(null, null, Map.of());
        CheckEntry quantity = CheckItemRules.setQuantity(empty, new BigDecimal("3.000000"));
        CheckEntry rated = CheckItemRules.setRating(quantity, 7, new BigDecimal("1.5"));
        assertEquals(new BigDecimal("3"), rated.quantity());
        assertEquals(new BigDecimal("1.5"), rated.ratings().get(7L));
        assertEquals("RATED", RatingStates.state(rated, 7));
        assertEquals(rated, CheckItemRules.setRating(rated, 7, new BigDecimal("1.5")));
        assertEquals(Map.of(), CheckItemRules.setRating(rated, 7, null).ratings());
        assertEquals(new BigDecimal("3"), CheckItemRules.setRating(rated, 7, null).quantity());
    }

    @Test
    void rejectsNegativeTooPreciseAboveQuantityAndLoweringQuantity() {
        assertError(() -> CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), -1), "QUANTITY_NEGATIVE");
        assertError(() -> CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 0), "QUANTITY_MUST_BE_POSITIVE");
        assertError(() -> CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), Double.NaN), "VALUE_NOT_A_NUMBER");
        assertError(() -> CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), new BigDecimal("0.0000001")), "TOO_MANY_DECIMALS");
        CheckEntry rated = CheckItemRules.setRating(CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 3), 9, 3);
        assertError(() -> CheckItemRules.setRating(rated, 9, 4), "VALUE_ABOVE_QUANTITY");
        assertError(() -> CheckItemRules.setQuantity(rated, 2), "QUANTITY_BELOW_VALUES");
        assertError(() -> CheckItemRules.setRating(new CheckEntry(null, null, Map.of()), 9, 0), "QUANTITY_REQUIRED");
    }

    @Test
    void quantityMaximumIsInclusiveAndValuesAboveItHaveTheirOwnCode() {
        CheckEntry maximum = CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 1_000_000);
        assertEquals(0, maximum.quantity().compareTo(new BigDecimal("1000000")));
        assertError(() -> CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 1_000_000.1), "QUANTITY_TOO_LARGE");
    }

    @Test
    void missingAndItemReasonStatesRemainDistinct() {
        assertEquals("MISSING", RatingStates.state(new CheckEntry(null, null, Map.of()), 1));
        CheckEntry itemReason = CheckItemRules.setReason(new CheckEntry(null, null, Map.of()), "nicht vorhanden");
        assertEquals("REASONED", RatingStates.state(itemReason, 1));
        assertEquals("ITEM", RatingStates.reasonLevel(itemReason, 1));
        assertEquals(null, itemReason.quantity());
        assertEquals(Map.of(), itemReason.ratings());
        assertEquals(Map.of(), itemReason.notRated());
        assertEquals(null, CheckItemRules.setReason(itemReason, null).reason());
    }

    @Test
    void ratingNoteAndValueReplaceOnlyTheirOwnFacetAndLastNonEmptyWriterWins() {
        CheckEntry initial = CheckItemRules.setRating(
                CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 3), 4, 2);
        CheckEntry reasoned = CheckItemRules.setRatingNote(initial, 4, true, "  nicht sichtbar  ");
        assertTrue(reasoned.ratings().isEmpty());
        assertEquals(Map.of(4L, "nicht sichtbar"), reasoned.notRated());
        assertEquals("REASONED", RatingStates.state(reasoned, 4));
        assertEquals("RATING", RatingStates.reasonLevel(reasoned, 4));
        assertEquals(reasoned, CheckItemRules.setRatingNote(reasoned, 4, true, "nicht sichtbar"));
        assertEquals(reasoned, CheckItemRules.setRating(reasoned, 4, null), "Wert leeren berührt die Begründungsfacette nicht");

        CheckEntry ratedAgain = CheckItemRules.setRating(reasoned, 4, 1);
        assertEquals(new BigDecimal("1"), ratedAgain.ratings().get(4L));
        assertTrue(ratedAgain.notRated().isEmpty());
        assertEquals(Map.of(4L, "nicht sichtbar"), ratedAgain.comments(), "die Begründung bleibt als Kommentar erhalten");
        CheckEntry clearedRating = CheckItemRules.setRating(ratedAgain, 4, null);
        assertTrue(clearedRating.ratings().isEmpty());
        assertTrue(clearedRating.notRated().isEmpty());
        assertEquals(Map.of(4L, "nicht sichtbar"), clearedRating.comments());
    }

    @Test
    void ratingNoteValidationAndClearDoNotCountAsValues() {
        CheckEntry empty = new CheckEntry(null, null, Map.of());
        assertError(() -> CheckItemRules.setRatingNote(empty, 4, true, "  "), "REASON_REQUIRED");
        assertError(() -> CheckItemRules.setRatingNote(empty, 4, true, "x".repeat(501)), "REASON_TOO_LONG");
        CheckEntry reasoned = CheckItemRules.setRatingNote(empty, 4, true, "valid");
        CheckEntry itemNotRated = new CheckEntry(null, "Prüfmerkmal-Grund", Map.of(), reasoned.notRated());
        assertThrows(ItemNotRatedException.class, () -> CheckItemRules.setQuantity(itemNotRated, 1));
        assertThrows(ItemNotRatedException.class, () -> CheckItemRules.setRating(itemNotRated, 8, 0));
        assertThrows(ItemNotRatedException.class, () -> CheckItemRules.setRatingNote(itemNotRated, 8, true, "another"));
        assertEquals(Map.of(4L, "valid"), reasoned.notRated());
        assertEquals("REASONED", RatingStates.state(reasoned, 4));
        assertEquals("RATING", RatingStates.reasonLevel(reasoned, 4));
        assertEquals("MISSING", RatingStates.state(CheckItemRules.setRatingNote(reasoned, 4, false, null), 4));
    }

    @Test
    void reasonedRatingDoesNotAllowZeroQuantity() {
        CheckEntry reasoned = CheckItemRules.setRatingNote(new CheckEntry(null, null, Map.of()), 4, true, "not applicable");
        assertError(() -> CheckItemRules.setQuantity(reasoned, 0), "QUANTITY_MUST_BE_POSITIVE");
    }

    @Test
    void commentIsIndependentOfValueAndTrimmed() {
        CheckEntry empty = new CheckEntry(null, null, Map.of());

        CheckEntry withoutQuantity = CheckItemRules.setRatingNote(empty, 4, false, "  Spiegel gesprungen  ");
        assertEquals(Map.of(4L, "Spiegel gesprungen"), withoutQuantity.comments(), "Kommentar ohne Menge und ohne Wert, Ränder entfernt");
        assertEquals(null, withoutQuantity.quantity());
        assertTrue(withoutQuantity.ratings().isEmpty());
        assertTrue(withoutQuantity.notRated().isEmpty());
        assertEquals("MISSING", RatingStates.state(withoutQuantity, 4));
        assertEquals(null, RatingStates.reasonLevel(withoutQuantity, 4));
        assertEquals("Spiegel gesprungen", RatingStates.comment(withoutQuantity, 4));
        assertEquals(withoutQuantity, CheckItemRules.setRatingNote(withoutQuantity, 4, false, "Spiegel gesprungen"));

        CheckEntry rated = CheckItemRules.setRating(CheckItemRules.setQuantity(empty, 3), 4, 2);
        CheckEntry commented = CheckItemRules.setRatingNote(rated, 4, false, "Spiegel gesprungen");
        assertEquals(new BigDecimal("2"), commented.ratings().get(4L), "Kommentar ändert den Wert nicht");
        assertEquals("RATED", RatingStates.state(commented, 4));
        assertEquals(new BigDecimal("3"), commented.quantity());

        CheckEntry blank = CheckItemRules.setRatingNote(commented, 4, false, "   ");
        assertTrue(blank.comments().isEmpty(), "leerer Kommentar entfernt ihn ohne Fehler");
        assertEquals(rated, blank, "der Wert bleibt");
        assertEquals(rated, CheckItemRules.setRatingNote(commented, 4, false, null));
        assertEquals(empty, CheckItemRules.setRatingNote(empty, 4, false, null), "kein Kommentar vorhanden: nichts zu entfernen");
        assertTrue(CheckItemRules.setRatingNote(withoutQuantity, 4, false, null).isEmpty());
        assertEquals(null, CheckItemRules.normalizeComment("   "));
        assertEquals("a b", CheckItemRules.normalizeComment("\n a b \t"));
    }

    @Test
    void refusesCommentAbove500() {
        CheckEntry empty = new CheckEntry(null, null, Map.of());
        assertFieldError(() -> CheckItemRules.setRatingNote(empty, 4, false, "x".repeat(501)), "comment", "REASON_TOO_LONG");
        assertFieldError(() -> CheckItemRules.setRatingNote(empty, 4, true, "x".repeat(501)), "comment", "REASON_TOO_LONG");
        assertFieldError(() -> CheckItemRules.setRatingNote(empty, 4, false, " " + "x".repeat(501) + " "), "comment", "REASON_TOO_LONG");
        assertEquals(500, CheckItemRules.setRatingNote(empty, 4, false, "x".repeat(500)).comments().get(4L).length(),
                "genau 500 Zeichen sind zulässig");
        assertEquals(500, CheckItemRules.setRatingNote(empty, 4, false, " " + "x".repeat(500) + " ").comments().get(4L).length(),
                "gezählt wird nach dem Entfernen der Ränder");
        CheckEntry existing = CheckItemRules.setRatingNote(empty, 4, false, "bleibt");
        assertError(() -> CheckItemRules.setRatingNote(existing, 4, false, "x".repeat(501)), "REASON_TOO_LONG");
        assertEquals(Map.of(4L, "bleibt"), existing.comments(), "ein abgelehnter Text ändert den vorhandenen Kommentar nicht");
    }

    @Test
    void notRatedWithoutCommentIsRefused() {
        CheckEntry rated = CheckItemRules.setRating(CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 3), 4, 2);
        assertFieldError(() -> CheckItemRules.setRatingNote(rated, 4, true, null), "comment", "REASON_REQUIRED");
        assertFieldError(() -> CheckItemRules.setRatingNote(rated, 4, true, "   "), "comment", "REASON_REQUIRED");
        assertEquals(new BigDecimal("2"), rated.ratings().get(4L), "abgelehnt: der Wert bleibt unverändert");
    }

    @Test
    void notRatedKeepsTextAsCommentOnSwitchBack() {
        CheckEntry rated = CheckItemRules.setRating(CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 3), 4, 2);
        CheckEntry commented = CheckItemRules.setRatingNote(rated, 4, false, "Spiegel gesprungen");

        CheckEntry notRated = CheckItemRules.setRatingNote(commented, 4, true, "Spiegel gesprungen");
        assertTrue(notRated.ratings().isEmpty(), "nicht bewertet entfernt den Wert");
        assertTrue(notRated.comments().isEmpty());
        assertEquals(Map.of(4L, "Spiegel gesprungen"), notRated.notRated());
        assertEquals("REASONED", RatingStates.state(notRated, 4));
        assertEquals("RATING", RatingStates.reasonLevel(notRated, 4));
        assertEquals("Spiegel gesprungen", RatingStates.comment(notRated, 4));

        CheckEntry back = CheckItemRules.setRatingNote(notRated, 4, false, "Spiegel gesprungen");
        assertEquals(Map.of(4L, "Spiegel gesprungen"), back.comments(), "Text muss als Kommentar erhalten bleiben");
        assertTrue(back.notRated().isEmpty());
        assertTrue(back.ratings().isEmpty(), "der Wert kommt nicht zurück");
        assertEquals("MISSING", RatingStates.state(back, 4), "ohne Wert gilt die Zeile als fehlend, nicht als begründet nicht bewertet");

        CheckEntry backWithoutText = CheckItemRules.setRatingNote(notRated, 4, false, null);
        assertTrue(backWithoutText.comments().isEmpty());
        assertTrue(backWithoutText.notRated().isEmpty());
    }

    @Test
    void valueOverNotRatedKeepsTextAsComment() {
        CheckEntry notRated = CheckItemRules.setRatingNote(CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 3),
                4, true, "nicht erreichbar");

        CheckEntry rated = CheckItemRules.setRating(notRated, 4, 1);

        assertEquals(new BigDecimal("1"), rated.ratings().get(4L));
        assertTrue(rated.notRated().isEmpty());
        assertEquals(Map.of(4L, "nicht erreichbar"), rated.comments());
        assertEquals("RATED", RatingStates.state(rated, 4));
        assertEquals(null, RatingStates.reasonLevel(rated, 4));
    }

    @Test
    void clearingValueKeepsComment() {
        CheckEntry commented = CheckItemRules.setRatingNote(
                CheckItemRules.setRating(CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 3), 4, 2),
                4, false, "Spiegel gesprungen");

        CheckEntry cleared = CheckItemRules.setRating(commented, 4, null);

        assertTrue(cleared.ratings().isEmpty());
        assertEquals(Map.of(4L, "Spiegel gesprungen"), cleared.comments());
        assertEquals("MISSING", RatingStates.state(cleared, 4));
    }

    @Test
    void quantityRulesCountOnlyValues() {
        CheckEntry commentedAndNotRated = CheckItemRules.setRatingNote(
                CheckItemRules.setRatingNote(CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 3),
                        4, false, "Kommentar"), 5, true, "Begründung");

        assertEquals(new BigDecimal("1"), CheckItemRules.setQuantity(commentedAndNotRated, 1).quantity(),
                "Kommentar und Begründung blockieren das Senken der Menge nicht");
        assertEquals(null, CheckItemRules.setQuantity(commentedAndNotRated, null).quantity(),
                "Kommentar und Begründung blockieren das Leeren der Menge nicht");
        CheckEntry commentWithoutQuantity = CheckItemRules.setRatingNote(new CheckEntry(null, null, Map.of()), 4, false, "ohne Menge");
        assertEquals(Map.of(4L, "ohne Menge"), commentWithoutQuantity.comments());

        CheckEntry withValue = CheckItemRules.setRating(CheckItemRules.setQuantity(commentedAndNotRated, 3), 4, 3);
        assertError(() -> CheckItemRules.setQuantity(withValue, 2), "QUANTITY_BELOW_VALUES");
        assertError(() -> CheckItemRules.setQuantity(withValue, null), "QUANTITY_BELOW_VALUES");
        assertError(() -> CheckItemRules.setRating(withValue, 4, 4), "VALUE_ABOVE_QUANTITY");
    }

    @Test
    void settingAndClearingItemReasonRemovesLowerStateAndBlankIsInvalid() {
        CheckEntry lowerState = new CheckEntry(new BigDecimal("3"), null, Map.of(4L, BigDecimal.ONE), Map.of(5L, "Zeile"));

        CheckEntry itemReason = CheckItemRules.setReason(lowerState, "  ausgeschlossen  ");

        assertEquals("ausgeschlossen", itemReason.reason());
        assertEquals(null, itemReason.quantity());
        assertEquals(Map.of(), itemReason.ratings());
        assertEquals(Map.of(), itemReason.notRated());
        assertEquals(itemReason, CheckItemRules.setReason(itemReason, "ausgeschlossen"));
        CheckEntry cleared = CheckItemRules.setReason(itemReason, null);
        assertEquals(null, cleared.reason());
        assertEquals(null, cleared.quantity());
        assertEquals(Map.of(), cleared.ratings());
        assertEquals(Map.of(), cleared.notRated());
        assertError(() -> CheckItemRules.setReason(lowerState, "   "), "REASON_REQUIRED");
        assertError(() -> CheckItemRules.setReason(lowerState, "x".repeat(501)), "REASON_TOO_LONG");
    }

    @Test
    void itemReasonRemovesRowCommentsAndRatings() {
        CheckEntry lowerState = new CheckEntry(new BigDecimal("3"), null, Map.of(4L, BigDecimal.ONE), Map.of(5L, "Zeile"),
                Map.of(4L, "Kommentar zum Wert", 6L, "nur Kommentar"), null);

        CheckEntry itemReason = CheckItemRules.setReason(lowerState, "ausgeschlossen");

        assertTrue(itemReason.comments().isEmpty(), "Kommentare müssen nach Begründung am Prüfmerkmal leer sein");
        assertTrue(itemReason.ratings().isEmpty());
        assertTrue(itemReason.notRated().isEmpty());
        assertEquals(null, RatingStates.comment(itemReason, 4));
        assertEquals(lowerState.comments(), CheckItemRules.setReason(lowerState, null).comments(),
                "ohne Begründung am Prüfmerkmal bleiben Kommentare stehen");
        assertThrows(ItemNotRatedException.class, () -> CheckItemRules.setRatingNote(itemReason, 4, false, "neu"));
        assertThrows(ItemNotRatedException.class, () -> CheckItemRules.setRatingNote(itemReason, 4, true, "neu"));
    }

    @Test
    void itemReasonTakesPrecedenceOverRatingReason() {
        CheckEntry entry = new CheckEntry(null, "Prüfmerkmal-Grund", Map.of(), Map.of(4L, "Zeilen-Grund"));

        assertEquals("REASONED", RatingStates.state(entry, 4));
        assertEquals("ITEM", RatingStates.reasonLevel(entry, 4));
    }

    @Test
    void unitExclusionClearsLowerStateAndBlocksEveryLowerWrite() {
        CheckEntry values = new CheckEntry(new BigDecimal("3"), null, Map.of(4L, BigDecimal.ONE), Map.of(5L, "Zeile"));
        CheckEntry excluded = UnitExclusionRules.setReason(values, "  komplett ausgeschlossen  ");

        assertEquals("komplett ausgeschlossen", excluded.unitReason());
        assertTrue(excluded.ratings().isEmpty());
        assertTrue(excluded.notRated().isEmpty());
        assertEquals(null, excluded.quantity());
        assertEquals("REASONED", RatingStates.state(excluded, 4));
        assertEquals("UNIT", RatingStates.reasonLevel(excluded, 4));
        assertEquals("komplett ausgeschlossen", RatingStates.reason(excluded, 4));
        CheckEntry conflicting = new CheckEntry(BigDecimal.ZERO, "Merkmal", Map.of(4L, BigDecimal.ONE),
                Map.of(5L, "Zeile"), "Prüfobjekt");
        assertEquals("UNIT", RatingStates.reasonLevel(conflicting, 4));
        assertEquals("Prüfobjekt", RatingStates.reason(conflicting, 4));
        assertThrows(UnitExcludedException.class, () -> CheckItemRules.setQuantity(excluded, 3));
        assertThrows(UnitExcludedException.class, () -> CheckItemRules.setRating(excluded, 4, 1));
        assertThrows(UnitExcludedException.class, () -> CheckItemRules.setRatingNote(excluded, 4, true, "Grund"));
        assertThrows(UnitExcludedException.class, () -> CheckItemRules.setRatingNote(excluded, 4, false, "Kommentar"));
        assertThrows(UnitExcludedException.class, () -> CheckItemRules.setReason(excluded, "Merkmal"));

        CheckEntry restored = UnitExclusionRules.setReason(excluded, null);
        assertEquals(null, restored.unitReason());
        assertTrue(restored.isEmpty());
        assertEquals("MISSING", RatingStates.state(restored, 4));
        CheckEntry inconsistent = new CheckEntry(new BigDecimal("3"), null, Map.of(4L, BigDecimal.ONE), Map.of(), "Grund");
        assertEquals(new CheckEntry(new BigDecimal("3"), null, Map.of(4L, BigDecimal.ONE), Map.of()),
                UnitExclusionRules.setReason(inconsistent, null), "Zurücknehmen löscht nur den Ausschlusszustand");
        assertThrows(ValidationException.class, () -> UnitExclusionRules.setReason(values, " "));
        assertThrows(ValidationException.class, () -> UnitExclusionRules.setReason(values, "x".repeat(501)));
    }

    @Test
    void unitExclusionRemovesRowCommentsAndClearingItKeepsTheRest() {
        CheckEntry commented = new CheckEntry(new BigDecimal("3"), null, Map.of(4L, BigDecimal.ONE), Map.of(5L, "Zeile"),
                Map.of(4L, "Kommentar"), null);

        CheckEntry excluded = UnitExclusionRules.setReason(commented, "komplett ausgeschlossen");

        assertTrue(excluded.comments().isEmpty(), "Prüfobjekt-Begründung entfernt Zeilenkommentare");
        assertTrue(UnitExclusionRules.setReason(excluded, null).isEmpty(), "Wiederaufnahme: Zeilen leer und ohne Kommentar");
        assertEquals(commented.comments(), UnitExclusionRules.setReason(
                new CheckEntry(null, null, Map.of(), Map.of(), Map.of(4L, "Kommentar"), null), null).comments());
    }

    private static void assertError(Runnable action, String code) {
        ValidationException error = assertThrows(ValidationException.class, action::run);
        assertEquals(code, error.fieldErrors().getFirst().code());
    }

    private static void assertFieldError(Runnable action, String field, String code) {
        ValidationException error = assertThrows(ValidationException.class, action::run);
        assertEquals(field, error.fieldErrors().getFirst().field());
        assertEquals(code, error.fieldErrors().getFirst().code());
    }
}
