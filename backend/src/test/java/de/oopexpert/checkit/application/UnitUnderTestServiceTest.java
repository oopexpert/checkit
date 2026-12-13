package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import de.oopexpert.checkit.*;

import java.util.*;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.schema.Category;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.schema.UnitUnderTest;
import de.oopexpert.checkit.domain.schema.UnitUnderTestAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.UnitUnderTestName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;

class UnitUnderTestServiceTest {
    private static final ClientRef CLIENT = new ClientRef(1, "Mandant", ClientRole.MANAGER);
    private final List<String> operations = new ArrayList<>();
    private final Map<Long, List<UnitUnderTest>> units = new HashMap<>();
    private final CategoryRepositoryPort categories = new CategoryRepositoryPort() {
        @Override public Optional<Category> findByNameKey(long client, String key) {
            operations.add("category:" + client + ":" + key);
            if (client == 1 && key.equals("büro")) return Optional.of(new Category(10, CategoryName.from("Büro"), 0));
            if (client == 2 && key.equals("büro")) return Optional.of(new Category(20, CategoryName.from("Büro"), 0));
            return Optional.empty();
        }
    };
    private final UnitUnderTestRepositoryPort repository = new UnitUnderTestRepositoryPort() {
        @Override public Optional<UnitUnderTest> findByNameKey(long client, String key) {
            operations.add("find:" + client + ":" + key);
            return units.getOrDefault(client, List.of()).stream().filter(unit -> unit.name().key().equals(key)).findFirst();
        }
        @Override public List<UnitUnderTest> findAllByClient(long client) { return units.getOrDefault(client, List.of()); }
        @Override public UnitUnderTest create(long client, long category, UnitUnderTestName name, String actor) {
            operations.add("create:" + client + ":" + category + ":" + actor);
             var value = new UnitUnderTest(units.getOrDefault(client, List.of()).size() + 1, name, category, "Büro", 0);
            units.computeIfAbsent(client, ignored -> new ArrayList<>()).add(value); return value;
        }
        @Override public UnitUnderTest rename(long client, long id, UnitUnderTestName name, String actor, long version) {
            operations.add("rename:" + client + ":" + id + ":" + name.value() + ":" + actor + ":" + version);
            List<UnitUnderTest> scoped = units.getOrDefault(client, List.of());
            int index = -1;
            for (int i = 0; i < scoped.size(); i++) if (scoped.get(i).id() == id) index = i;
            if (index < 0) throw new NotFoundException("UNIT_UNDER_TEST_NOT_FOUND");
            UnitUnderTest current = scoped.get(index);
            if (current.version() != version) throw new VersionConflictException();
            if (findByNameKey(client, name.key()).filter(other -> other.id() != id).isPresent()) throw new UnitUnderTestAlreadyExistsException();
             UnitUnderTest updated = new UnitUnderTest(id, name, current.categoryId(), current.categoryName(), current.version() + 1);
            scoped.set(index, updated); return updated;
        }
    };
    @Test void validatesCategoryThenChecksClientWideNameAndWritesActor() {
        var service = service();
        var created = service.create(CLIENT, "Raum 1", "Büro");
        assertEquals("Büro", created.category());
        assertEquals(List.of("category:1:büro", "find:1:raum 1", "create:1:10:manager"), operations);
        operations.clear();
        var duplicate = assertThrows(UnitUnderTestAlreadyExistsException.class,
                () -> service.create(CLIENT, "RAUM 1", "Büro"));
        assertEquals("NAME_TAKEN", duplicate.fieldErrors().getFirst().code());
        assertEquals(List.of("category:1:büro", "find:1:raum 1"), operations);
    }
    @Test void validatesRequiredAndUnknownCategoryBeforeDuplicateLookup() {
        var service = service();
        var required = assertThrows(ValidationException.class, () -> service.create(CLIENT, "Raum", " "));
        assertEquals("CATEGORY_REQUIRED", required.fieldErrors().getFirst().code());
        assertEquals(List.of(), operations);
        var unknown = assertThrows(ValidationException.class, () -> service.create(CLIENT, "Raum", "Fehlt"));
        assertEquals("CATEGORY_UNKNOWN", unknown.fieldErrors().getFirst().code());
        assertEquals(List.of("category:1:fehlt"), operations);
        operations.clear();
        assertEquals("Raum", service.create(new ClientRef(2, "Fremd", ClientRole.MANAGER), "Raum", "Büro").name());
    }
    @Test void sortsInGermanOrder() {
        service().create(CLIENT, "Zebra", "Büro"); service().create(CLIENT, "Ähre", "Büro");
        assertEquals(List.of("Ähre", "Zebra"), service().list(CLIENT).stream().map(UnitUnderTestService.UnitUnderTestView::name).toList());
    }
    @Test void findsAndRenamesWithinClientAllowsCaseChangeNoOpAndRejectsOtherNameOrStaleVersion() {
         units.put(1L, new ArrayList<>(List.of(new UnitUnderTest(1, UnitUnderTestName.from("Raum 1"), 10, "Büro", 0),
                 new UnitUnderTest(2, UnitUnderTestName.from("Küche"), 11, "Flur", 0))));
        var service = service();
        assertEquals("Büro", service.find(CLIENT, "RAUM 1").category());
        operations.clear();
        var renamed = service.rename(CLIENT, "Raum 1", " RAUM 1 ", 0);
        assertEquals("RAUM 1", renamed.name()); assertEquals("Büro", renamed.category()); assertEquals(1, renamed.version());
        assertEquals(List.of("find:1:raum 1", "find:1:raum 1", "rename:1:1:RAUM 1:manager:0", "find:1:raum 1"), operations);

        operations.clear();
        assertEquals(1, service.rename(CLIENT, "RAUM 1", "RAUM 1", 0).version());
        assertEquals(List.of("find:1:raum 1"), operations);

        operations.clear();
        var duplicate = assertThrows(UnitUnderTestAlreadyExistsException.class, () -> service.rename(CLIENT, "RAUM 1", "KÜCHE", 1));
        assertEquals("NAME_TAKEN", duplicate.fieldErrors().getFirst().code());
        assertEquals(List.of("find:1:raum 1", "find:1:küche"), operations);

        operations.clear();
        assertThrows(VersionConflictException.class, () -> service.rename(CLIENT, "RAUM 1", "Neuer Raum", 0));
        assertEquals(List.of("find:1:raum 1"), operations);
        assertThrows(NotFoundException.class, () -> service.find(CLIENT, "fehlt"));
    }
    @Test void deleteLooksUpNameThenDeletesExactlyOnce() {
        units.put(1L, new ArrayList<>(List.of(new UnitUnderTest(7, UnitUnderTestName.from("WC"), 10, "Büro", 0))));
        UnitUnderTestRepositoryPort deletingRepository = new UnitUnderTestRepositoryPort() {
            @Override public Optional<UnitUnderTest> findByNameKey(long client, String key) {
                operations.add("find:" + client + ":" + key);
                return units.getOrDefault(client, List.of()).stream().filter(unit -> unit.name().key().equals(key)).findFirst();
            }
            @Override public void deleteWithCheckElements(long client, long unitId) {
                operations.add("deleteWithCheckElements:" + client + ":" + unitId);
            }
        };
        var service = new UnitUnderTestService(deletingRepository, categories,
                new AuthenticationPort() { @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); } });

        service.delete(CLIENT, "wc");

        assertEquals(List.of("find:1:wc", "deleteWithCheckElements:1:7"), operations);
        operations.clear();
        NotFoundException missing = assertThrows(NotFoundException.class, () -> service.delete(CLIENT, "missing"));
        assertEquals("UNIT_UNDER_TEST_NOT_FOUND", missing.code());
        assertEquals(List.of("find:1:missing"), operations);
    }

    private UnitUnderTestService service() {
        AuthenticationPort auth = new AuthenticationPort() { @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); } };
        return new UnitUnderTestService(repository, categories, auth);
    }
}
