package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CategoryRepositoryPort;
import de.oopexpert.checkit.CategoryTypeRepositoryPort;
import de.oopexpert.checkit.CheckElementTypeRepositoryPort;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.schema.Category;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.schema.CategoryTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.schema.CheckElementType;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.schema.Importance;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.reference.ReferenceConflictException;
import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class CategoryTypeServiceTest {
    private static final ClientRef CLIENT = new ClientRef(1, "Client A", ClientRole.MANAGER);
    private final List<String> operations = new ArrayList<>();
    private final TestCategoryRepository categories = new TestCategoryRepository();
    private final TestTypeRepository types = new TestTypeRepository();
    private final TestAssignmentRepository assignments = new TestAssignmentRepository();
    private final CategoryTypeService service = new CategoryTypeService(assignments, categories, types,
            new AuthenticationPort() {
                @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); }
            });

    @BeforeEach
    void setUp() {
        operations.clear();
        categories.values.clear();
        types.values.clear();
        assignments.values.clear();
        categories.values.add(new Category(10, CategoryName.from("Sanitär"), 0));
    }

    @Test
    void reportsBothRequiredFieldsBeforeAnyLookup() {
        ValidationException error = assertThrows(ValidationException.class, () -> service.assign(CLIENT, "Sanitär", " ", null));
        assertEquals(List.of("checkElementType:CHECK_ELEMENT_TYPE_REQUIRED", "importance:IMPORTANCE_REQUIRED"),
                error.fieldErrors().stream().map(field -> field.field() + ":" + field.code()).toList());
        assertEquals(List.of(), operations);
    }

    @Test
    void checksCategoryThenTenantTypeAndDuplicateBeforeCreating() {
        assertEquals("CATEGORY_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.assign(CLIENT, "Missing", "Sauberkeit", 5)).code());
        assertEquals(List.of("category:1:missing"), operations);

        operations.clear();
        ValidationException unknown = assertThrows(ValidationException.class,
                () -> service.assign(CLIENT, "Sanitär", "Fremd", 5));
        assertEquals("CHECK_ELEMENT_TYPE_UNKNOWN", unknown.fieldErrors().getFirst().code());
        assertEquals("checkElementType", unknown.fieldErrors().getFirst().field());
        assertEquals(List.of("category:1:sanitär", "type:1:fremd"), operations);

        operations.clear();
        types.values.add(type(1, "Sauberkeit", "Stück"));
        assignments.values.add(assignment(1, "Sauberkeit", "Stück", 5, 0));
        FieldConflictException duplicate = assertThrows(FieldConflictException.class,
                () -> service.assign(CLIENT, "Sanitär", "Sauberkeit", 8));
        assertEquals("CATEGORY_TYPE_ALREADY_EXISTS", duplicate.code());
        assertEquals("CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED", duplicate.fieldErrors().getFirst().code());
        assertEquals(5, assignments.values.getFirst().importance().value());
        assertEquals(List.of("category:1:sanitär", "type:1:sauberkeit", "assignment:1:10:sauberkeit"), operations);
    }

    @Test
    void createsWithActorAndListsInGermanOrder() {
        types.values.add(type(1, "Zebra", "Stück"));
        types.values.add(type(2, "Ähre", "m²"));
        CategoryTypeService.CategoryTypeView created = service.assign(CLIENT, "Sanitär", "Zebra", 5);
        assertEquals("manager", assignments.actor);
        assertEquals("Zebra", created.name());
        assertEquals(5, created.importance());
        assignments.values.add(assignment(2, "Ähre", "m²", 2, 0));
        assertEquals(List.of("Ähre", "Zebra"), service.list(CLIENT, "Sanitär").items().stream()
                .map(CategoryTypeService.CategoryTypeView::name).toList());
    }

    @Test
    void noOpIgnoresVersionAndDoesNotWriteOrCheckVersion() {
        assignments.values.add(assignment(1, "Sauberkeit", "Stück", 5, 7));
        CategoryTypeService.CategoryTypeView unchanged = service.changeImportance(CLIENT, "Sanitär", "Sauberkeit", 5, 0);
        assertEquals(7, unchanged.version());
        assertEquals(List.of("category:1:sanitär", "assignment:1:10:sauberkeit"), operations);
    }

    @Test
    void rejectsStaleVersionAndChangesCurrentAssignmentWithActor() {
        assignments.values.add(assignment(1, "Sauberkeit", "Stück", 5, 7));
        assertThrows(VersionConflictException.class,
                () -> service.changeImportance(CLIENT, "Sanitär", "Sauberkeit", 6, 6));
        assertEquals(5, assignments.values.getFirst().importance().value());
        CategoryTypeService.CategoryTypeView changed = service.changeImportance(CLIENT, "Sanitär", "Sauberkeit", 6, 7);
        assertEquals(6, changed.importance());
        assertEquals(8, changed.version());
        assertEquals("manager", assignments.actor);
    }

    @Test
    void reportsMissingAssignmentAndValidatesImportanceBeforeSearch() {
        assertEquals("IMPORTANCE_OUT_OF_RANGE", assertThrows(ValidationException.class,
                () -> service.changeImportance(CLIENT, "Missing", "Missing", 2.5, 0)).fieldErrors().getFirst().code());
        assertEquals(List.of(), operations);
        assertEquals("CATEGORY_TYPE_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.changeImportance(CLIENT, "Sanitär", "Missing", 5, 0)).code());
        assertTrue(operations.contains("assignment:1:10:missing"));
    }

    @Test
    void removesUnusedAssignmentWithoutNameLookup() {
        assignments.values.add(assignment(1, "Sauberkeit", "Stück", 5, 0));
        service.remove(CLIENT, "Sanitär", "Sauberkeit");
        assertEquals(List.of("category:1:sanitär", "assignment:1:10:sauberkeit", "delete"), operations);
        assertTrue(assignments.values.isEmpty());
    }

    @Test
    void reportsMissingCategoryOrAssignmentBeforeDelete() {
        assertEquals("CATEGORY_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.remove(CLIENT, "Missing", "Sauberkeit")).code());
        assertEquals(List.of("category:1:missing"), operations);
        operations.clear();
        assertEquals("CATEGORY_TYPE_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.remove(CLIENT, "Sanitär", "Missing")).code());
        assertEquals(List.of("category:1:sanitär", "assignment:1:10:missing"), operations);
    }

    @Test
    void blockedRemovalNamesUnitsSortedGermanBeforeLimitWithTotal() {
        assignments.values.add(assignment(1, "Sauberkeit", "Stück", 5, 0));
        List<String> names = List.of("Zulu", "Ähre", "aBC", "Abc", "Öl", "Apfel", "Müller", "Beta", "Aal", "Zebra", "Ärger", "Gamma");
        assignments.blockers = names;
        ReferenceConflictException conflict = assertThrows(ReferenceConflictException.class,
                () -> service.remove(CLIENT, "Sanitär", "Sauberkeit"));
        assertEquals("CATEGORY_TYPE_IN_USE", conflict.code());
        assertEquals(12, conflict.total());
        assertEquals(List.of("Aal", "aBC", "Abc", "Ähre", "Apfel", "Ärger", "Beta", "Gamma", "Müller", "Öl"),
                conflict.references().stream().map(ReferenceConflictException.Reference::name).toList());
        assertTrue(conflict.references().stream().allMatch(reference -> reference.kind().equals("UNIT_UNDER_TEST")));
        assertEquals(null, conflict.totals());
        assertEquals(List.of("category:1:sanitär", "assignment:1:10:sauberkeit", "delete", "findUnitNamesUsing",
                "findProfileNamesUsing"), operations);
        assertEquals(1, assignments.values.size());
    }

    @Test
    void reportsCheckElementsAndProfilesInOneAnswer() {
        assignments.values.add(assignment(1, "Sauberkeit", "Stück", 5, 0));
        assignments.blockers = List.of("WC");
        assignments.profileBlockers = List.of("Standard", "Intensiv");
        ReferenceConflictException conflict = assertThrows(ReferenceConflictException.class,
                () -> service.remove(CLIENT, "Sanitär", "Sauberkeit"));
        assertEquals(java.util.Map.of("UNIT_UNDER_TEST", 1, "PROFILE", 2), conflict.totals());
        assertEquals(3, conflict.total());
        assertEquals(List.of("UNIT_UNDER_TEST", "PROFILE", "PROFILE"),
                conflict.references().stream().map(ReferenceConflictException.Reference::kind).toList());
        assertEquals(List.of("WC", "Intensiv", "Standard"),
                conflict.references().stream().map(ReferenceConflictException.Reference::name).toList());
    }

    @Test
    void retriesOnceWhenBlockersVanishAndThenRemoves() {
        assignments.values.add(assignment(1, "Sauberkeit", "Stück", 5, 0));
        assignments.blockers = List.of("WC");
        assignments.releaseAfterNextDelete = true;
        service.remove(CLIENT, "Sanitär", "Sauberkeit");
        assertEquals(List.of("category:1:sanitär", "assignment:1:10:sauberkeit", "delete", "findUnitNamesUsing",
                "findProfileNamesUsing", "delete"),
                operations);
        assertTrue(assignments.values.isEmpty());
    }

    private static CheckElementType type(long id, String name, String unit) {
        return new CheckElementType(id, CheckElementTypeName.from(name), unit, 0);
    }

    private static CategoryTypeAssignment assignment(long id, String name, String unit, int importance, long version) {
        return new CategoryTypeAssignment(id, CheckElementTypeName.from(name), unit, Importance.rehydrate(importance), version);
    }

    private final class TestCategoryRepository extends CategoryRepositoryPort {
        private final List<Category> values = new ArrayList<>();
        @Override public Optional<Category> findByNameKey(long clientId, String nameKey) {
            operations.add("category:" + clientId + ":" + nameKey);
            return values.stream().filter(value -> value.name().key().equals(nameKey)).findFirst();
        }
    }

    private final class TestTypeRepository extends CheckElementTypeRepositoryPort {
        private final List<CheckElementType> values = new ArrayList<>();
        @Override public Optional<CheckElementType> findByNameKey(long clientId, String nameKey) {
            operations.add("type:" + clientId + ":" + nameKey);
            return values.stream().filter(value -> value.name().key().equals(nameKey)).findFirst();
        }
    }

    private final class TestAssignmentRepository extends CategoryTypeRepositoryPort {
        private final List<CategoryTypeAssignment> values = new ArrayList<>();
        private List<String> blockers = List.of();
        private List<String> profileBlockers = List.of();
        private boolean releaseAfterNextDelete;
        private String actor;
        @Override public List<CategoryTypeAssignment> findAllByCategory(long clientId, long categoryId) {
            operations.add("list:" + clientId + ":" + categoryId);
            return List.copyOf(values);
        }
        @Override public Optional<CategoryTypeAssignment> findByTypeNameKey(long clientId, long categoryId, String key) {
            operations.add("assignment:" + clientId + ":" + categoryId + ":" + key);
            return values.stream().filter(value -> value.typeName().key().equals(key)).findFirst();
        }
        @Override public CategoryTypeAssignment create(long clientId, long categoryId, CheckElementType type,
                Importance importance, String creator) {
            operations.add("create:" + clientId + ":" + categoryId);
            actor = creator;
            CategoryTypeAssignment created = new CategoryTypeAssignment(values.size() + 1L, type.name(), type.unit(), importance, 0);
            values.add(created);
            return created;
        }
        @Override public CategoryTypeAssignment changeImportance(long clientId, CategoryTypeAssignment current,
                Importance importance, String editor, long expectedVersion) {
            operations.add("change:" + expectedVersion);
            actor = editor;
            CategoryTypeAssignment changed = new CategoryTypeAssignment(current.id(), current.typeName(), current.unit(),
                    importance, current.version() + 1);
            values.replaceAll(value -> value.id() == current.id() ? changed : value);
            return changed;
        }
        @Override public void delete(long clientId, long assignmentId) {
            operations.add("delete");
            if (!blockers.isEmpty() || !profileBlockers.isEmpty()) {
                if (releaseAfterNextDelete) { blockers = List.of(); profileBlockers = List.of(); releaseAfterNextDelete = false; }
                throw new ReferenceRestrictedException();
            }
            if (!values.removeIf(value -> value.id() == assignmentId)) throw new NotFoundException("CATEGORY_TYPE_NOT_FOUND");
        }
        @Override public List<String> findUnitNamesUsing(long clientId, long assignmentId) {
            operations.add("findUnitNamesUsing");
            return blockers;
        }
        @Override public List<String> findProfileNamesUsing(long clientId, long assignmentId) {
            operations.add("findProfileNamesUsing");
            return profileBlockers;
        }
    }
}
