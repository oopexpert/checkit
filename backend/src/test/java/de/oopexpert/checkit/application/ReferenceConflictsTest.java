package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.domain.ReferenceConflictException;
import de.oopexpert.checkit.domain.ReferenceRestrictedException;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class ReferenceConflictsTest {
    @Test void successfulDeleteDoesNotLoadNames() {
        AtomicInteger lookups = new AtomicInteger();
        ReferenceConflicts.deleteOrConflict(() -> { }, () -> { lookups.incrementAndGet(); return List.of(); }, "IN_USE", "KIND");
        assertEquals(0, lookups.get());
    }

    @Test void reportsSortedNamesBeforeLimitAndKeepsTotal() {
        List<String> names = List.of("Zulu", "Ähre", "Aal", "Apfel", "Beta", "Gamma", "Delta", "Epsilon", "Theta", "Omega", "Müller", "Öl");
        ReferenceConflictException conflict = assertThrows(ReferenceConflictException.class, () ->
                ReferenceConflicts.deleteOrConflict(() -> { throw new ReferenceRestrictedException(); },
                        () -> names, "CATEGORY_IN_USE", "UNIT_UNDER_TEST"));
        assertEquals("CATEGORY_IN_USE", conflict.code());
        assertEquals(12, conflict.total());
        assertEquals(List.of("Aal", "Ähre", "Apfel", "Beta", "Delta", "Epsilon", "Gamma", "Müller", "Öl", "Omega"),
                conflict.references().stream().map(ReferenceConflictException.Reference::name).toList());
        assertTrue(conflict.references().stream().allMatch(reference -> reference.kind().equals("UNIT_UNDER_TEST")));
    }

    @Test void retriesOnceWhenNamesHaveDisappeared() {
        AtomicInteger deletes = new AtomicInteger();
        AtomicInteger lookups = new AtomicInteger();
        ReferenceConflicts.deleteOrConflict(() -> {
            if (deletes.getAndIncrement() == 0) throw new ReferenceRestrictedException();
        }, () -> { lookups.incrementAndGet(); return List.of(); }, "IN_USE", "KIND");
        assertEquals(2, deletes.get());
        assertEquals(1, lookups.get());
    }

    @Test void secondRestrictedDeleteWithNoNamesBecomesEmptyConflict() {
        AtomicInteger deletes = new AtomicInteger();
        ReferenceConflictException conflict = assertThrows(ReferenceConflictException.class, () ->
                ReferenceConflicts.deleteOrConflict(() -> { deletes.incrementAndGet(); throw new ReferenceRestrictedException(); },
                        List::of, "IN_USE", "KIND"));
        assertEquals(2, deletes.get());
        assertEquals(0, conflict.total());
    }

    @Test void unrelatedExceptionsPropagateWithoutNameLookup() {
        List<String> calls = new ArrayList<>();
        IllegalStateException failure = new IllegalStateException("persistence");
        assertEquals(failure, assertThrows(IllegalStateException.class, () ->
                ReferenceConflicts.deleteOrConflict(() -> { calls.add("delete"); throw failure; },
                        () -> { calls.add("names"); return List.of(); }, "IN_USE", "KIND")));
        assertEquals(List.of("delete"), calls);
    }
}
