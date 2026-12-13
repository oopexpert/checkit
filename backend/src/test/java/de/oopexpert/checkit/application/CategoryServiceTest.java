package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CategoryRepositoryPort;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.schema.Category;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.reference.ReferenceConflictException;
import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import de.oopexpert.checkit.domain.shared.ValidationException;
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

    @Test void deletesCategoryAndReportsSortedNamesAfterDeleteAttempt() {
        var repository = new CategoryRepositoryPort() {
            @Override public Optional<Category> findByNameKey(long clientId, String nameKey) {
                operations.add("find:" + clientId + ":" + nameKey);
                return Optional.of(category(7, "Sanitär"));
            }
            @Override public void deleteWithAssignments(long clientId, long categoryId) {
                operations.add("delete:" + clientId + ":" + categoryId);
                throw new ReferenceRestrictedException();
            }
            @Override public List<String> findUnitNamesUsing(long clientId, long categoryId) {
                operations.add("names:" + clientId + ":" + categoryId);
                return List.of("Zulu", "Ähre", "Aal", "aBC", "Abc", "Apfel", "Ärger", "Beta", "Gamma", "Müller", "Öl", "Omega");
            }
            @Override public List<String> findProfileNamesUsing(long clientId, long categoryId) {
                operations.add("profiles:" + clientId + ":" + categoryId);
                return List.of();
            }
        };
        ReferenceConflictException conflict = assertThrows(ReferenceConflictException.class,
                () -> service(repository).delete(FIRST, "Sanitär"));
        assertEquals("CATEGORY_IN_USE", conflict.code());
        assertEquals(12, conflict.total());
        assertEquals(null, conflict.totals());
        assertEquals(List.of("Aal", "aBC", "Abc", "Ähre", "Apfel", "Ärger", "Beta", "Gamma", "Müller", "Öl"),
                conflict.references().stream().map(ReferenceConflictException.Reference::name).toList());
        assertEquals(List.of("find:1:sanitär", "delete:1:7", "names:1:7", "profiles:1:7"), operations);
    }

    @Test void reportsUnitsUnderTestAndProfilesInOneAnswer() {
        CategoryRepositoryPort repository = new CategoryRepositoryPort() {
            @Override public Optional<Category> findByNameKey(long clientId, String nameKey) {
                return Optional.of(category(7, "Sanitär"));
            }
            @Override public void deleteWithAssignments(long clientId, long categoryId) { throw new ReferenceRestrictedException(); }
            @Override public List<String> findUnitNamesUsing(long clientId, long categoryId) { return List.of("Waschbecken"); }
            @Override public List<String> findProfileNamesUsing(long clientId, long categoryId) { return List.of("Intensiv", "Standard"); }
        };

        ReferenceConflictException conflict = assertThrows(ReferenceConflictException.class,
                () -> service(repository).delete(FIRST, "Sanitär"));

        assertEquals(java.util.Map.of("UNIT_UNDER_TEST", 1, "PROFILE", 2), conflict.totals());
        assertEquals(3, conflict.total());
        assertEquals(List.of("UNIT_UNDER_TEST", "PROFILE", "PROFILE"),
                conflict.references().stream().map(ReferenceConflictException.Reference::kind).toList());
        assertEquals(List.of("Waschbecken", "Intensiv", "Standard"),
                conflict.references().stream().map(ReferenceConflictException.Reference::name).toList());
    }

    @Test void deletesWithoutNameLookupAndReportsMissingCategoryBeforeDelete() {
        CategoryRepositoryPort repository = new CategoryRepositoryPort() {
            @Override public Optional<Category> findByNameKey(long clientId, String nameKey) {
                operations.add("find:" + clientId + ":" + nameKey);
                return nameKey.equals("missing") ? Optional.empty() : Optional.of(category(7, "Sanitär"));
            }
            @Override public void deleteWithAssignments(long clientId, long categoryId) { operations.add("delete:" + clientId + ":" + categoryId); }
            @Override public List<String> findUnitNamesUsing(long clientId, long categoryId) { operations.add("names"); return List.of(); }
            @Override public List<String> findProfileNamesUsing(long clientId, long categoryId) { operations.add("profiles"); return List.of(); }
        };
        var service = service(repository);
        service.delete(FIRST, "Sanitär");
        assertEquals(List.of("find:1:sanitär", "delete:1:7"), operations);
        operations.clear();
        assertEquals("CATEGORY_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.delete(FIRST, "Missing")).code());
        assertEquals(List.of("find:1:missing"), operations);
    }

    @Test void retriesAfterEmptyNamesAndReportsConflictAfterSecondEmptyResult() {
        var repository = new CategoryRepositoryPort() {
            int deleteAttempts;
            @Override public Optional<Category> findByNameKey(long clientId, String nameKey) {
                operations.add("find");
                return Optional.of(category(7, "Sanitär"));
            }
            @Override public void deleteWithAssignments(long clientId, long categoryId) {
                operations.add("delete");
                if (deleteAttempts++ < 2) throw new ReferenceRestrictedException();
            }
            @Override public List<String> findUnitNamesUsing(long clientId, long categoryId) {
                operations.add("names");
                return List.of();
            }
            @Override public List<String> findProfileNamesUsing(long clientId, long categoryId) { operations.add("profiles"); return List.of(); }
        };
        ReferenceConflictException conflict = assertThrows(ReferenceConflictException.class,
                () -> service(repository).delete(FIRST, "Sanitär"));
        assertEquals(0, conflict.total());
        assertEquals(List.of("find", "delete", "names", "profiles", "delete", "names", "profiles"), operations);
    }

    @Test void retriesDeleteOnceWhenBlockersDisappear() {
        var repository = new CategoryRepositoryPort() {
            int deleteAttempts;
            @Override public Optional<Category> findByNameKey(long clientId, String nameKey) {
                operations.add("find");
                return Optional.of(category(7, "Sanitär"));
            }
            @Override public void deleteWithAssignments(long clientId, long categoryId) {
                operations.add("delete");
                if (deleteAttempts++ == 0) throw new ReferenceRestrictedException();
            }
            @Override public List<String> findUnitNamesUsing(long clientId, long categoryId) {
                operations.add("names");
                return List.of();
            }
            @Override public List<String> findProfileNamesUsing(long clientId, long categoryId) { operations.add("profiles"); return List.of(); }
        };
        service(repository).delete(FIRST, "Sanitär");
        assertEquals(List.of("find", "delete", "names", "profiles", "delete"), operations);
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
        var conflict = assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                () -> service.rename(FIRST, "büro", "KÜCHE", 1));
        assertEquals("NAME_TAKEN", conflict.fieldErrors().getFirst().code());
        assertThrows(de.oopexpert.checkit.domain.shared.VersionConflictException.class,
                () -> service.rename(FIRST, "büro", "Neu", 0));
        assertEquals("CATEGORY_NOT_FOUND", assertThrows(de.oopexpert.checkit.domain.shared.NotFoundException.class,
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
                if (index < 0) throw new de.oopexpert.checkit.domain.shared.NotFoundException("CATEGORY_NOT_FOUND");
                Category current = scoped.get(index);
                if (current.version() != version) throw new de.oopexpert.checkit.domain.shared.VersionConflictException();
                Category updated = new Category(categoryId, name, version + 1);
                scoped.set(index, updated);
                return updated;
            }
        };
    }

    private static Category category(long id, String name) { return new Category(id, CategoryName.from(name), 0); }
}
