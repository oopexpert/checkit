package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CategoryRepositoryPort;
import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.checkit.domain.Category;
import de.oopexpert.checkit.domain.CategoryName;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.ClientRole;
import de.oopexpert.checkit.domain.FieldConflictException;
import de.oopexpert.checkit.domain.FieldError;
import de.oopexpert.checkit.domain.ValidationException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class CategoryServiceTest {
    private static final ClientRef FIRST = new ClientRef(1, "Küche", ClientRole.MANAGER);
    private static final ClientRef SECOND = new ClientRef(2, "Büro", ClientRole.MANAGER);
    private final Map<Long, List<Category>> saved = new HashMap<>();
    private final List<String> operations = new ArrayList<>();

    @Test void validatesThenFindsDuplicateThenWritesAndScopesNamesToClient() {
        var service = service();
        service.create(FIRST, " Büro ");
        assertEquals(List.of("find:1:büro", "create:1:manager"), operations);
        operations.clear();
        var duplicate = assertThrows(FieldConflictException.class, () -> service.create(FIRST, "BÜRO"));
        assertEquals("CATEGORY_ALREADY_EXISTS", duplicate.code());
        assertEquals("NAME_TAKEN", duplicate.fieldErrors().getFirst().code());
        assertEquals(List.of("find:1:büro"), operations);
        operations.clear();
        service.create(SECOND, "Büro");
        assertEquals(List.of("find:2:büro", "create:2:manager"), operations);
    }

    @Test void validatesNameCodes() {
        var service = service();
        assertNameCode(service, "  ", "NAME_REQUIRED");
        assertNameCode(service, "a".repeat(101), "NAME_TOO_LONG");
        assertNameCode(service, "Bad/Name", "NAME_INVALID");
        assertNameCode(service, "new", "NAME_RESERVED");
    }

    @Test void listsCategoriesUsingGermanCaseInsensitiveOrderWithoutIds() {
        saved.put(1L, new ArrayList<>(List.of(category(1, "Zebra"), category(2, "Ähre"),
                category(3, "apfel"), category(4, "Apfel"))));
        var result = service().list(FIRST);
        assertEquals(List.of("Ähre", "apfel", "Apfel", "Zebra"), result.stream()
                .map(CategoryService.CategoryView::name).toList());
        assertEquals(List.of(0L, 0L, 0L, 0L), result.stream().map(CategoryService.CategoryView::version).toList());
    }

    @Test void writesOnlyAfterValidationAndNameLookup() {
        CategoryRepositoryPort repository = repository();
        CategoryService service = service(repository);
        assertThrows(ValidationException.class, () -> service.create(FIRST, "new"));
        assertEquals(List.of(), operations);
    }

    @Test void findsAndRenamesWithinClientAllowsCaseChangeNoOpAndRejectsOtherNameOrStaleVersion() {
        var service = service();
        var original = service.create(FIRST, "Büro");
        operations.clear();
        assertEquals(original, service.find(FIRST, "BÜRO"));
        var caseChange = service.rename(FIRST, "büro", "BÜRO", 0);
        assertEquals("BÜRO", caseChange.name());
        assertEquals(1, caseChange.version());
        assertEquals(caseChange, service.rename(FIRST, "büro", "BÜRO", 0));
        assertEquals(1, saved.get(1L).getFirst().version());
        service.create(FIRST, "Küche");
        var conflict = assertThrows(de.oopexpert.checkit.domain.FieldConflictException.class,
                () -> service.rename(FIRST, "büro", "KÜCHE", 1));
        assertEquals("NAME_TAKEN", conflict.fieldErrors().getFirst().code());
        assertThrows(de.oopexpert.checkit.domain.VersionConflictException.class,
                () -> service.rename(FIRST, "büro", "Neu", 0));
        assertEquals("CATEGORY_NOT_FOUND", assertThrows(de.oopexpert.checkit.domain.NotFoundException.class,
                () -> service.find(FIRST, "alt")).code());
    }

    private void assertNameCode(CategoryService service, String raw, String expected) {
        ValidationException failure = assertThrows(ValidationException.class, () -> service.create(FIRST, raw));
        assertEquals(expected, failure.fieldErrors().getFirst().code());
        assertEquals("name", failure.fieldErrors().getFirst().field());
    }

    private CategoryService service() { return service(repository()); }

    private CategoryService service(CategoryRepositoryPort repository) {
        AuthenticationPort authentication = new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); }
        };
        return new CategoryService(repository, authentication);
    }

    private CategoryRepositoryPort repository() {
        return new CategoryRepositoryPort() {
            @Override public Optional<Category> findByNameKey(long clientId, String nameKey) {
                operations.add("find:" + clientId + ":" + nameKey);
                return saved.getOrDefault(clientId, List.of()).stream()
                        .filter(category -> category.name().key().equals(nameKey)).findFirst();
            }
            @Override public List<Category> findAllByClient(long clientId) {
                return List.copyOf(saved.getOrDefault(clientId, List.of()));
            }
            @Override public Category create(long clientId, CategoryName name, String actor) {
                operations.add("create:" + clientId + ":" + actor);
                Category category = new Category(saved.getOrDefault(clientId, List.of()).size() + 1L, name, 0);
                saved.computeIfAbsent(clientId, ignored -> new ArrayList<>()).add(category);
                return category;
            }
            @Override public Category rename(long clientId, long categoryId, CategoryName name, String actor, long version) {
                operations.add("rename:" + clientId + ":" + categoryId + ":" + actor + ":" + version);
                List<Category> scoped = saved.getOrDefault(clientId, List.of());
                int index = -1;
                for (int i = 0; i < scoped.size(); i++) if (scoped.get(i).id() == categoryId) index = i;
                if (index < 0) throw new de.oopexpert.checkit.domain.NotFoundException("CATEGORY_NOT_FOUND");
                Category current = scoped.get(index);
                if (current.version() != version) throw new de.oopexpert.checkit.domain.VersionConflictException();
                Category updated = new Category(categoryId, name, version + 1);
                scoped.set(index, updated);
                return updated;
            }
        };
    }

    private static Category category(long id, String name) { return new Category(id, CategoryName.from(name), 0); }
}
