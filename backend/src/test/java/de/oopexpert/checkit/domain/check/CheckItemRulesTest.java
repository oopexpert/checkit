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
    void zeroQuantityIsReasonedAndItemReasonClearsAllLowerState() {
        CheckEntry ratedZero = CheckItemRules.setRating(CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 3), 1, 0);
        assertTrue(ratedZero.ratings().containsKey(1L));
        CheckEntry zero = CheckItemRules.setQuantity(ratedZero, 0);
        assertTrue(zero.ratings().isEmpty());
        assertEquals("QUANTITY_ZERO", RatingStates.state(zero, 1));
        assertEquals("MISSING", RatingStates.state(new CheckEntry(null, null, Map.of()), 1));
        CheckEntry itemReason = CheckItemRules.setReason(zero, "nicht vorhanden");
        assertEquals("REASONED", RatingStates.state(itemReason, 1));
        assertEquals("ITEM", RatingStates.reasonLevel(itemReason, 1));
        assertEquals(null, itemReason.quantity());
        assertEquals(Map.of(), itemReason.ratings());
        assertEquals(Map.of(), itemReason.notRated());
        assertEquals(null, CheckItemRules.setReason(itemReason, null).reason());
    }

    @Test
    void ratingReasonAndValueReplaceOnlyTheirOwnFacetAndLastNonEmptyWriterWins() {
        CheckEntry initial = CheckItemRules.setRating(
                CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 3), 4, 2);
        CheckEntry reasoned = CheckItemRules.setRatingReason(initial, 4, "  nicht sichtbar  ");
        assertTrue(reasoned.ratings().isEmpty());
        assertEquals(Map.of(4L, "nicht sichtbar"), reasoned.notRated());
        assertEquals("REASONED", RatingStates.state(reasoned, 4));
        assertEquals("RATING", RatingStates.reasonLevel(reasoned, 4));
        assertEquals(reasoned, CheckItemRules.setRatingReason(reasoned, 4, "nicht sichtbar"));
        assertEquals(reasoned, CheckItemRules.setRating(reasoned, 4, null), "Wert leeren berührt die Begründungsfacette nicht");

        CheckEntry ratedAgain = CheckItemRules.setRating(reasoned, 4, 1);
        assertEquals(new BigDecimal("1"), ratedAgain.ratings().get(4L));
        assertTrue(ratedAgain.notRated().isEmpty());
        CheckEntry clearedRating = CheckItemRules.setRating(ratedAgain, 4, null);
        assertTrue(clearedRating.ratings().isEmpty());
        assertTrue(clearedRating.notRated().isEmpty());
    }

    @Test
    void ratingReasonValidationAndClearDoNotCountAsValues() {
        CheckEntry empty = new CheckEntry(null, null, Map.of());
        assertError(() -> CheckItemRules.setRatingReason(empty, 4, "  "), "REASON_REQUIRED");
        assertError(() -> CheckItemRules.setRatingReason(empty, 4, "x".repeat(501)), "REASON_TOO_LONG");
        CheckEntry reasoned = CheckItemRules.setRatingReason(empty, 4, "valid");
        CheckEntry itemNotRated = new CheckEntry(null, "Prüfmerkmal-Grund", Map.of(), reasoned.notRated());
        assertThrows(ItemNotRatedException.class, () -> CheckItemRules.setQuantity(itemNotRated, 0));
        assertThrows(ItemNotRatedException.class, () -> CheckItemRules.setRating(itemNotRated, 8, 0));
        assertThrows(ItemNotRatedException.class, () -> CheckItemRules.setRatingReason(itemNotRated, 8, "another"));
        assertEquals(Map.of(4L, "valid"), reasoned.notRated());
        assertEquals("REASONED", RatingStates.state(reasoned, 4));
        assertEquals("RATING", RatingStates.reasonLevel(reasoned, 4));
        assertEquals("MISSING", RatingStates.state(CheckItemRules.setRatingReason(reasoned, 4, null), 4));
    }

    @Test
    void reasonedRatingDoesNotAffectQuantityValidation() {
        CheckEntry reasoned = CheckItemRules.setRatingReason(new CheckEntry(null, null, Map.of()), 4, "not applicable");
        CheckEntry quantity = CheckItemRules.setQuantity(reasoned, 0);
        assertEquals("REASONED", RatingStates.state(quantity, 4));
        assertEquals("RATING", RatingStates.reasonLevel(quantity, 4));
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
    void zeroOfZeroKeepsExistingRatingReason() {
        CheckEntry zero = CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 0);
        CheckEntry reasoned = CheckItemRules.setRatingReason(zero, 4, "not applicable");

        CheckEntry updated = CheckItemRules.setRating(reasoned, 4, 0);
        assertEquals(Map.of(4L, "not applicable"), updated.notRated());
        assertEquals("REASONED", RatingStates.state(updated, 4));
        assertEquals("RATING", RatingStates.reasonLevel(updated, 4));
    }

    @Test
    void itemReasonTakesPrecedenceOverRatingReasonAndZeroQuantity() {
        CheckEntry entry = new CheckEntry(BigDecimal.ZERO, "Prüfmerkmal-Grund", Map.of(), Map.of(4L, "Zeilen-Grund"));

        assertEquals("REASONED", RatingStates.state(entry, 4));
        assertEquals("ITEM", RatingStates.reasonLevel(entry, 4));
    }

    @Test
    void ratingReasonTakesPrecedenceOverZeroQuantity() {
        CheckEntry entry = new CheckEntry(BigDecimal.ZERO, null, Map.of(), Map.of(4L, "Zeilen-Grund"));

        assertEquals("REASONED", RatingStates.state(entry, 4));
        assertEquals("RATING", RatingStates.reasonLevel(entry, 4));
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
        assertThrows(UnitExcludedException.class, () -> CheckItemRules.setRatingReason(excluded, 4, "Grund"));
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

    private static void assertError(Runnable action, String code) {
        ValidationException error = assertThrows(ValidationException.class, action::run);
        assertEquals(code, error.fieldErrors().getFirst().code());
    }
}
