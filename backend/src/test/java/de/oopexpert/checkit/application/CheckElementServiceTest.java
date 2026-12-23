package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CategoryTypeRepositoryPort;
import de.oopexpert.checkit.CheckElementRepositoryPort;
import de.oopexpert.checkit.UnitUnderTestRepositoryPort;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.schema.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.schema.CheckElement;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.schema.Importance;
import de.oopexpert.checkit.domain.schema.Level;
import de.oopexpert.checkit.domain.schema.DefaultQuantity;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.schema.UnitUnderTest;
import de.oopexpert.checkit.domain.schema.UnitUnderTestName;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.math.BigDecimal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class CheckElementServiceTest {
    private static final ClientRef CLIENT = new ClientRef(1, "Client A", ClientRole.MANAGER);
    private final List<String> operations = new ArrayList<>();
    private final TestUnitRepository units = new TestUnitRepository();
    private final TestCategoryTypeRepository categoryTypes = new TestCategoryTypeRepository();
    private final TestCheckElementRepository elements = new TestCheckElementRepository();
    private final CheckElementService service = new CheckElementService(elements, units, categoryTypes,
            new AuthenticationPort() {
                @Override public AuthenticatedUser currentUser() {
                    return new AuthenticatedUser("manager", false, false, false);
                }
            });

    @BeforeEach
    void setUp() {
        operations.clear();
        units.values.clear();
        categoryTypes.values.clear();
        elements.values.clear();
        units.values.add(new UnitUnderTest(3, UnitUnderTestName.from("WC"), 10, "Sanitär", 0));
        categoryTypes.values.add(assignment(1, "Sauberkeit", "Stück", 10));
        categoryTypes.values.add(assignment(2, "Ähre", "m²", 10));
    }

    @Test
    void validatesTypeAndDefaultQuantityTogetherBeforeAnyLookup() {
        ValidationException error = assertThrows(ValidationException.class,
                () -> service.create(CLIENT, "WC", " ", new BigDecimal("0.0000001")));
        assertEquals(List.of("checkElementType:CHECK_ELEMENT_TYPE_REQUIRED", "defaultQuantity:DEFAULT_QUANTITY_OUT_OF_RANGE"),
                error.fieldErrors().stream().map(field -> field.field() + ":" + field.code()).toList());
        assertEquals(java.util.Map.of("min", 0, "max", 1_000_000, "maxDecimals", 6), error.fieldErrors().get(1).params());
        assertTrue(operations.isEmpty());

        ValidationException invalidDefault = assertThrows(ValidationException.class,
                () -> service.changeDefaultQuantity(CLIENT, "Missing", "Unknown", Double.NaN, 0));
        assertEquals("DEFAULT_QUANTITY_OUT_OF_RANGE", invalidDefault.fieldErrors().getFirst().code());
        assertTrue(operations.isEmpty());
    }

    @Test
    void createsOnlyAssignedTypeAndReportsMissingUnitUnknownTypeAndDuplicate() {
        assertEquals("UNIT_UNDER_TEST_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.create(CLIENT, "Missing", "Sauberkeit", null)).code());
        assertEquals(List.of("unit:1:missing"), operations);

        operations.clear();
        ValidationException unknown = assertThrows(ValidationException.class,
                () -> service.create(CLIENT, "WC", "Fremd", null));
        assertEquals("CHECK_ELEMENT_TYPE_UNKNOWN", unknown.fieldErrors().getFirst().code());
        assertEquals(List.of("unit:1:wc", "assignment:1:10:fremd"), operations);

        operations.clear();
        elements.values.add(element(1, "Sauberkeit", "Stück", 8, 0));
        FieldConflictException duplicate = assertThrows(FieldConflictException.class,
                () -> service.create(CLIENT, "WC", "Sauberkeit", 12));
        assertEquals("CHECK_ELEMENT_ALREADY_EXISTS", duplicate.code());
        assertEquals("CHECK_ELEMENT_ALREADY_PRESENT", duplicate.fieldErrors().getFirst().code());
        assertEquals(new BigDecimal("8"), elements.values.getFirst().defaultQuantity().value());
        assertEquals(List.of("unit:1:wc", "assignment:1:10:sauberkeit", "element:1:3:sauberkeit"), operations);
    }

    @Test
    void sortsListAndCreatesWithActorAndOptionalValue() {
        elements.values.add(element(1, "Zebra", "Stück", null, 0));
        elements.values.add(element(2, "Ähre", "m²", 4, 1));
        CheckElementService.CheckElementView created = service.create(CLIENT, "WC", "Sauberkeit", null);
        assertEquals("manager", elements.actor);
        assertEquals("Sauberkeit", created.checkElementType());
        assertNull(created.defaultQuantity());
        assertEquals(List.of("Ähre", "Sauberkeit", "Zebra"), service.list(CLIENT, "WC").items().stream()
                .map(CheckElementService.CheckElementView::checkElementType).toList());
        assertEquals("Sanitär", service.list(CLIENT, "WC").categoryName());
    }

    @Test
    void changesAndClearsDefaultQuantityButNoOpDoesNotCheckVersionOrWrite() {
        elements.values.add(element(1, "Sauberkeit", "Stück", new BigDecimal("5.00"), 7));
        CheckElementService.CheckElementView unchanged = service.changeDefaultQuantity(CLIENT, "WC", "Sauberkeit", new BigDecimal("5.0"), 0);
        assertEquals(7, unchanged.version());
        assertEquals(List.of("unit:1:wc", "element:1:3:sauberkeit"), operations);

        operations.clear();
        assertThrows(VersionConflictException.class,
                () -> service.changeDefaultQuantity(CLIENT, "WC", "Sauberkeit", 6, 6));
        assertEquals(new BigDecimal("5"), elements.values.getFirst().defaultQuantity().value());
        CheckElementService.CheckElementView cleared = service.changeDefaultQuantity(CLIENT, "WC", "Sauberkeit", null, 7);
        assertNull(cleared.defaultQuantity());
        assertEquals(8, cleared.version());
        assertEquals("manager", elements.actor);
        assertTrue(operations.contains("changeDefaultQuantity"));
    }

    @Test
    void removesElementAndSecondRemovalIsNotFound() {
        elements.values.add(element(1, "Sauberkeit", "Stück", 5, 0));
        service.remove(CLIENT, "WC", "Sauberkeit");
        assertTrue(elements.values.isEmpty());
        assertEquals("CHECK_ELEMENT_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.remove(CLIENT, "WC", "Sauberkeit")).code());
        assertEquals(List.of("unit:1:wc", "element:1:3:sauberkeit", "delete", "unit:1:wc", "element:1:3:sauberkeit"),
                operations);
    }

    @Test
    void managerChangeSetsAutoCreatedFalse() {
        var fake = new de.oopexpert.checkit.FakeCheckElementRepository();
        var fakeService = new CheckElementService(fake, units, categoryTypes, manager());
        var created = fake.followUp(1, 3, categoryTypes.values.getFirst(), new BigDecimal("4"), "anna");
        assertTrue(fake.isAutoCreated(created.id()), "vom Pruefer nachgefuehrt: automatisch angelegt");

        var changed = fakeService.changeDefaultQuantity(CLIENT, "WC", "Sauberkeit", 6, created.version());

        assertEquals(new BigDecimal("6"), changed.defaultQuantity());
        assertEquals(created.version() + 1, changed.version());
        assertFalse(fake.isAutoCreated(created.id()), "jede Pflege durch den Manager macht die Zeile zur manuell gepflegten");
    }

    @Test
    void unchangedValueSaveKeepsAutoCreated() {
        var fake = new de.oopexpert.checkit.FakeCheckElementRepository();
        var fakeService = new CheckElementService(fake, units, categoryTypes, manager());
        var created = fake.followUp(1, 3, categoryTypes.values.getFirst(), new BigDecimal("4"), "anna");

        var unchanged = fakeService.changeDefaultQuantity(CLIENT, "WC", "Sauberkeit", new BigDecimal("4.0"), created.version());

        assertEquals(created.version(), unchanged.version());
        assertTrue(fake.isAutoCreated(created.id()), "Speichern ohne Aenderung ist ein No-Op und markiert nicht um");
        assertFalse(fake.calls().contains("changeDefaultQuantity"), fake.calls().toString());
    }

    private static AuthenticationPort manager() {
        return new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); }
        };
    }
    private static CategoryTypeAssignment assignment(long id, String name, String unit, long categoryId) {
        return new CategoryTypeAssignment(id, CheckElementTypeName.from(name), unit, Importance.rehydrate(1), Level.rehydrate(5), 0);
    }

    private static CheckElement element(long id, String name, String unit, Number defaultQuantity, long version) {
        return new CheckElement(id, CheckElementTypeName.from(name), unit, DefaultQuantity.rehydrate(defaultQuantity), version);
    }

    private final class TestUnitRepository extends UnitUnderTestRepositoryPort {
        private final List<UnitUnderTest> values = new ArrayList<>();
        @Override public Optional<UnitUnderTest> findByNameKey(long clientId, String nameKey) {
            operations.add("unit:" + clientId + ":" + nameKey);
            return values.stream().filter(value -> value.name().key().equals(nameKey)).findFirst();
        }
    }

    private final class TestCategoryTypeRepository extends CategoryTypeRepositoryPort {
        private final List<CategoryTypeAssignment> values = new ArrayList<>();
        @Override public Optional<CategoryTypeAssignment> findByTypeNameKey(long clientId, long categoryId, String key) {
            operations.add("assignment:" + clientId + ":" + categoryId + ":" + key);
            return values.stream().filter(value -> value.typeName().key().equals(key)).findFirst();
        }
    }

    private final class TestCheckElementRepository extends CheckElementRepositoryPort {
        private final List<CheckElement> values = new ArrayList<>();
        private String actor;
        @Override public List<CheckElement> findAllByUnit(long clientId, long unitId) {
            operations.add("list:" + clientId + ":" + unitId);
            return List.copyOf(values);
        }
        @Override public Optional<CheckElement> findByTypeNameKey(long clientId, long unitId, String key) {
            operations.add("element:" + clientId + ":" + unitId + ":" + key);
            return values.stream().filter(value -> value.typeName().key().equals(key)).findFirst();
        }
        @Override public CheckElement create(long clientId, long unitId, CategoryTypeAssignment assignment,
                DefaultQuantity defaultQuantity, String creator) {
            operations.add("create");
            actor = creator;
            CheckElement created = new CheckElement(values.size() + 1L, assignment.typeName(), assignment.unit(), defaultQuantity, 0);
            values.add(created);
            return created;
        }
        @Override public CheckElement changeDefaultQuantity(long clientId, CheckElement current, DefaultQuantity defaultQuantity,
                String editor, long expectedVersion) {
            operations.add("changeDefaultQuantity");
            actor = editor;
            CheckElement changed = new CheckElement(current.id(), current.typeName(), current.unit(), defaultQuantity,
                    current.version() + 1);
            values.replaceAll(value -> value.id() == current.id() ? changed : value);
            return changed;
        }
        @Override public void delete(long clientId, long id) {
            operations.add("delete");
            values.removeIf(value -> value.id() == id);
        }
    }
}
