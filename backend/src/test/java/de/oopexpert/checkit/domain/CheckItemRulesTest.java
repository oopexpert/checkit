package de.oopexpert.checkit.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.Test;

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
    void zeroQuantityIsReasonedAndDropsZeroRatingsAndReasonCanBeCleared() {
        CheckEntry ratedZero = CheckItemRules.setRating(CheckItemRules.setQuantity(new CheckEntry(null, null, Map.of()), 3), 1, 0);
        assertTrue(ratedZero.ratings().containsKey(1L));
        CheckEntry zero = CheckItemRules.setQuantity(ratedZero, 0);
        assertTrue(zero.ratings().isEmpty());
        assertEquals("QUANTITY_ZERO", RatingStates.state(zero, 1));
        assertEquals("MISSING", RatingStates.state(new CheckEntry(null, null, Map.of()), 1));
        assertEquals("REASONED", RatingStates.state(CheckItemRules.setReason(new CheckEntry(null, null, Map.of()), "nicht vorhanden"), 1));
        assertEquals(null, CheckItemRules.setReason(zero, null).reason());
    }

    private static void assertError(Runnable action, String code) {
        ValidationException error = assertThrows(ValidationException.class, action::run);
        assertEquals(code, error.fieldErrors().getFirst().code());
    }
}
