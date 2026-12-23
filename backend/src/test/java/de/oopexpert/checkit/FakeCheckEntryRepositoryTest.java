package de.oopexpert.checkit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.domain.check.Check;
import de.oopexpert.checkit.domain.check.CheckCompletedException;
import de.oopexpert.checkit.domain.check.CheckEntry;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.check.CheckState;
import de.oopexpert.checkit.domain.check.UnitExcludedException;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Der Fake spiegelt die Regeln des JDBC-Repositories (gemeinsame {@code CheckItemRules}) fuer Slice- und Dienst-Tests. */
class FakeCheckEntryRepositoryTest {
    private static final UUID CHECK = UUID.fromString("00000000-0000-0000-0000-0000000000f1");
    private static final CheckScope SCOPE = new CheckScope(1, "anna");
    private static final long UNIT = 10, ITEM = 20, QUALITY = 30, OTHER_QUALITY = 31;

    private CheckState state = CheckState.OPEN;
    private boolean known = true;
    private final FakeCheckEntryRepository entries = new FakeCheckEntryRepository(new FakeCheckRepository(null, null, null) {
        @Override public Optional<Check> find(CheckScope scope, UUID id) {
            return known ? Optional.of(new Check(CHECK, "Profil", 1, Instant.EPOCH, "anna", state)) : Optional.empty();
        }
    }, new FakeReleaseRequiredRatingSource());

    @Test
    void storesCommentsNextToValuesAndKeepsTheTextOverStateSwitches() {
        entries.putQuantity(SCOPE, CHECK, UNIT, ITEM, new BigDecimal("3"), "anna");
        entries.putRating(SCOPE, CHECK, UNIT, ITEM, QUALITY, new BigDecimal("2"));

        CheckEntry commented = entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, false, "  Spiegel gesprungen  ");
        assertEquals(Map.of(QUALITY, "Spiegel gesprungen"), commented.comments());
        assertEquals(Map.of(QUALITY, new BigDecimal("2")), commented.ratings());
        assertEquals(commented, entries.find(SCOPE, CHECK, UNIT, ITEM), "find liefert den gespeicherten Kommentar");

        CheckEntry notRated = entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, true, "Spiegel gesprungen");
        assertEquals(Map.of(QUALITY, "Spiegel gesprungen"), notRated.notRated());
        assertTrue(notRated.ratings().isEmpty());
        assertTrue(notRated.comments().isEmpty());

        CheckEntry back = entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, false, "Spiegel gesprungen");
        assertEquals(Map.of(QUALITY, "Spiegel gesprungen"), entries.find(SCOPE, CHECK, UNIT, ITEM).comments());
        assertTrue(back.notRated().isEmpty());
        assertTrue(entries.calls().contains("putRatingNote:" + CHECK));
    }

    @Test
    void idempotentReplayAndClearingLeaveNoRowBehind() {
        CheckEntry first = entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, false, "Kommentar");
        assertEquals(first, entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, false, "Kommentar"));

        assertTrue(entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, false, null).isEmpty());
        assertTrue(entries.find(SCOPE, CHECK, UNIT, ITEM).isEmpty());
        assertTrue(entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, OTHER_QUALITY, false, null).isEmpty(),
                "(false, null) ohne vorhandenen Kommentar ist kein Fehler");
    }

    @Test
    void refusesNotRatedWithoutTextAndTooLongTextWithoutChangingTheRow() {
        entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, false, "bleibt");

        var required = assertThrows(ValidationException.class, () -> entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, true, " "));
        assertEquals("REASON_REQUIRED", required.fieldErrors().getFirst().code());
        var tooLong = assertThrows(ValidationException.class,
                () -> entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, false, "x".repeat(501)));
        assertEquals("REASON_TOO_LONG", tooLong.fieldErrors().getFirst().code());
        assertEquals(Map.of(QUALITY, "bleibt"), entries.find(SCOPE, CHECK, UNIT, ITEM).comments());
    }

    @Test
    void unitExclusionDeletesRowCommentsAndBlocksFurtherNotes() {
        entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, false, "Kommentar");

        entries.putUnitReason(SCOPE, CHECK, UNIT, "Prüfobjekt nicht bewertbar");

        assertTrue(entries.find(SCOPE, CHECK, UNIT, ITEM).comments().isEmpty());
        assertThrows(UnitExcludedException.class, () -> entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, false, "neu"));
    }

    @Test
    void refusesNotesOnCompletedAndUnknownChecks() {
        known = false;
        assertEquals("CHECK_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, false, "x")).code());
        known = true;
        state = CheckState.COMPLETED;
        assertThrows(CheckCompletedException.class, () -> entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, false, "x"));
        assertTrue(entries.find(SCOPE, CHECK, UNIT, ITEM).isEmpty(), "nichts gespeichert");
    }

    @Test
    void resetForgetsComments() {
        entries.putRatingNote(SCOPE, CHECK, UNIT, ITEM, QUALITY, false, "Kommentar");

        entries.reset();

        assertTrue(entries.find(SCOPE, CHECK, UNIT, ITEM).isEmpty());
    }
}
