package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import de.oopexpert.checkit.*;
import de.oopexpert.checkit.domain.*;
import java.util.*;
import org.junit.jupiter.api.Test;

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
            var value = new UnitUnderTest(units.getOrDefault(client, List.of()).size() + 1, name, "Büro", 0);
            units.computeIfAbsent(client, ignored -> new ArrayList<>()).add(value); return value;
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
    private UnitUnderTestService service() {
        AuthenticationPort auth = new AuthenticationPort() { @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); } };
        return new UnitUnderTestService(repository, categories, auth);
    }
}
