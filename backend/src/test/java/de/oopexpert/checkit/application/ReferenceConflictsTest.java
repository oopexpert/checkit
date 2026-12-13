package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.domain.reference.ReferenceConflictException;
import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import java.util.ArrayList;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class ReferenceConflictsTest {
    @Test void deleteOrConflictByKindReturnsOrderedKindsAndTotalsAndRetriesOnlyWhenAllListsAreEmpty() {
        AtomicInteger deletes = new AtomicInteger();
        var names = new LinkedHashMap<String, List<String>>();
        names.put("UNIT_UNDER_TEST", List.of("Waschbecken"));
        names.put("PROFILE", List.of("Intensiv", "Standard"));
        ReferenceConflictException conflict = assertThrows(ReferenceConflictException.class, () ->
                ReferenceConflicts.deleteOrConflictByKind(() -> { deletes.incrementAndGet(); throw new ReferenceRestrictedException(); },
                        () -> names, "CATEGORY_TYPE_IN_USE"));
        assertEquals(1, deletes.get());
        assertEquals(List.of("UNIT_UNDER_TEST", "PROFILE", "PROFILE"),
                conflict.references().stream().map(ReferenceConflictException.Reference::kind).toList());
        assertEquals(List.of("Waschbecken", "Intensiv", "Standard"),
                conflict.references().stream().map(ReferenceConflictException.Reference::name).toList());
        assertEquals(java.util.Map.of("UNIT_UNDER_TEST", 1, "PROFILE", 2), conflict.totals());
        assertEquals(3, conflict.total());
    }

    @Test void truncatesEachKindIndependentlyAndKeepsUntruncatedTotals() {
        var names = new LinkedHashMap<String, List<String>>();
        names.put("UNIT_UNDER_TEST", java.util.stream.IntStream.range(0, 12).mapToObj(index -> "Unit " + index).toList());
        names.put("PROFILE", java.util.stream.IntStream.range(0, 12).mapToObj(index -> "Profile " + index).toList());
        ReferenceConflictException conflict = ReferenceConflicts.ofKinds("IN_USE", names);
        assertEquals(24, conflict.total());
        assertEquals(java.util.Map.of("UNIT_UNDER_TEST", 12, "PROFILE", 12), conflict.totals());
        assertEquals(20, conflict.references().size());
        assertEquals(10, conflict.references().stream().filter(reference -> reference.kind().equals("UNIT_UNDER_TEST")).count());
        assertEquals(10, conflict.references().stream().filter(reference -> reference.kind().equals("PROFILE")).count());
    }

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
