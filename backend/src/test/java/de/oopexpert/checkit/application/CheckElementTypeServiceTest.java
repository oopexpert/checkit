package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckElementTypeRepositoryPort;

import java.util.*;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.reference.ReferenceConflictException;
import de.oopexpert.checkit.domain.schema.CheckElementType;
import de.oopexpert.checkit.domain.schema.CheckElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;

class CheckElementTypeServiceTest {
    private static final ClientRef FIRST = new ClientRef(1, "Client A", ClientRole.MANAGER);
    @Test void validatesUnitAndNameBeforeLookingUpAndCreating() {
        List<String> operations = new ArrayList<>(); Map<Long, List<CheckElementType>> values = new HashMap<>();
        var repository = new CheckElementTypeRepositoryPort() {
            @Override public Optional<CheckElementType> findByNameKey(long client, String key) {
                operations.add("find:" + client + ":" + key);
                return values.getOrDefault(client, List.of()).stream().filter(v -> v.name().key().equals(key)).findFirst();
            }
            @Override public CheckElementType create(long client, CheckElementTypeName name, String unit, String actor) {
                operations.add("create:" + actor + ":" + unit);
                var value = new CheckElementType(values.getOrDefault(client, List.of()).size() + 1L, name, unit, 0);
                values.computeIfAbsent(client, ignored -> new ArrayList<>()).add(value); return value;
            }
        };
        AuthenticationPort authentication = new AuthenticationPort() { @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); } };
        var service = new CheckElementTypeService(repository, authentication);
        var created = service.create(FIRST, " Büro ", " Stück ");
        assertEquals("Stück", created.unit()); assertEquals(List.of("find:1:büro", "create:manager:Stück"), operations);
        operations.clear(); assertEquals(null, service.create(FIRST, "Ohne Einheit", "  ").unit());
        operations.clear(); var duplicate = assertThrows(CheckElementTypeAlreadyExistsException.class, () -> service.create(FIRST, "BÜRO", null));
        assertEquals("NAME_TAKEN", duplicate.fieldErrors().getFirst().code()); assertEquals(List.of("find:1:büro"), operations);
        operations.clear(); var tooLong = assertThrows(ValidationException.class, () -> service.create(FIRST, "Neu", "😀".repeat(21)));
        assertEquals("UNIT_TOO_LONG", tooLong.fieldErrors().getFirst().code()); assertEquals(List.of(), operations);
    }
    @Test void sortsValues() {
        var fake = new de.oopexpert.checkit.FakeCheckElementTypeRepository();
        AuthenticationPort authentication = new AuthenticationPort() { @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); } };
        var service = new CheckElementTypeService(fake, authentication);
        service.create(FIRST, "Büro", null); service.create(FIRST, "Ähre", null);
        assertEquals(List.of("Ähre", "Büro"), service.list(FIRST).stream().map(CheckElementTypeService.CheckElementTypeView::name).toList());
    }
    @Test void updatesNameAndUnitAndRejectsOtherNameButAllowsOwnCaseAndNoOp() {
        var fake = new de.oopexpert.checkit.FakeCheckElementTypeRepository();
        AuthenticationPort auth = new AuthenticationPort() { @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); } };
        var service = new CheckElementTypeService(fake, auth);
        var created = service.create(FIRST, "Büro", "Stück"); service.create(FIRST, "Küche", null);
        var changed = service.update(FIRST, "BÜRO", "BÜRO", "m²", created.version());
        assertEquals("BÜRO", changed.name()); assertEquals("m²", changed.unit()); assertEquals(1, changed.version());
        assertEquals(1, service.update(FIRST, "Büro", "BÜRO", "m²", 1).version());
        assertEquals(null, service.update(FIRST, "BÜRO", "BÜRO", "  ", 1).unit());
        assertThrows(CheckElementTypeAlreadyExistsException.class, () -> service.update(FIRST, "BÜRO", "Küche", null, 2));
        assertThrows(VersionConflictException.class, () -> service.update(FIRST, "BÜRO", "Neu", null, 0));
        assertEquals("CHECK_ELEMENT_TYPE_NOT_FOUND", assertThrows(NotFoundException.class, () -> service.find(FIRST, "alt")).code());
    }

    @Test void deletesTypeAndLooksUpNamesOnlyAfterRestriction() {
        var fake = new de.oopexpert.checkit.FakeCheckElementTypeRepository();
        AuthenticationPort auth = new AuthenticationPort() { @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); } };
        var service = new CheckElementTypeService(fake, auth);
        service.create(FIRST, "Sauberkeit", null);
        fake.resetCalls();

        service.delete(FIRST, "Sauberkeit");

        assertEquals(List.of("findByNameKey", "delete"), fake.calls());
        fake.resetCalls();
        assertTrue(fake.findByNameKey(FIRST.id(), "sauberkeit").isEmpty());
        fake.resetCalls();
        assertEquals("CHECK_ELEMENT_TYPE_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.delete(FIRST, "Sauberkeit")).code());
        assertEquals(List.of("findByNameKey"), fake.calls());
    }

    @Test void reportsSortedLimitedCategoryNamesAndRetriesOnceWhenReferencesDisappear() {
        var fake = new de.oopexpert.checkit.FakeCheckElementTypeRepository();
        AuthenticationPort auth = new AuthenticationPort() { @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); } };
        var service = new CheckElementTypeService(fake, auth);
        var created = service.create(FIRST, "Sauberkeit", null);
        List<String> names = List.of("Zulu", "Ähre", "aBC", "Abc", "Öl", "Apfel", "Müller", "Beta", "Aal", "Zebra", "Ärger", "Gamma");
        fake.blockType(FIRST.id(), 1, names);
        fake.resetCalls();

        ReferenceConflictException conflict = assertThrows(ReferenceConflictException.class, () -> service.delete(FIRST, "Sauberkeit"));

        assertEquals("CHECK_ELEMENT_TYPE_IN_USE", conflict.code());
        assertEquals(12, conflict.total());
        assertEquals(List.of("Aal", "aBC", "Abc", "Ähre", "Apfel", "Ärger", "Beta", "Gamma", "Müller", "Öl"),
                conflict.references().stream().map(ReferenceConflictException.Reference::name).toList());
        assertTrue(conflict.references().stream().allMatch(reference -> reference.kind().equals("CATEGORY")));
        assertEquals(List.of("findByNameKey", "delete", "findCategoryNamesUsing"), fake.calls());

        fake.resetCalls();
        fake.releaseBlockersAfterNextDelete();
        service.delete(FIRST, created.name());
        assertEquals(List.of("findByNameKey", "delete", "findCategoryNamesUsing", "delete"), fake.calls());
        fake.resetCalls();
        assertFalse(fake.findByNameKey(FIRST.id(), "sauberkeit").isPresent());
    }
}
