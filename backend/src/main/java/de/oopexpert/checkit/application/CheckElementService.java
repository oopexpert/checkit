package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CategoryTypeRepositoryPort;
import de.oopexpert.checkit.CheckElementRepositoryPort;
import de.oopexpert.checkit.UnitUnderTestRepositoryPort;
import de.oopexpert.checkit.domain.schema.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.schema.CheckElement;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.schema.DefaultQuantity;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.schema.UnitUnderTest;
import de.oopexpert.checkit.domain.schema.UnitUnderTestName;
import de.oopexpert.checkit.domain.shared.Validation;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class CheckElementService {
    private final CheckElementRepositoryPort elements;
    private final UnitUnderTestRepositoryPort units;
    private final CategoryTypeRepositoryPort categoryTypes;
    private final AuthenticationPort authentication;

    public CheckElementService(CheckElementRepositoryPort elements, UnitUnderTestRepositoryPort units,
            CategoryTypeRepositoryPort categoryTypes, AuthenticationPort authentication) {
        this.elements = elements;
        this.units = units;
        this.categoryTypes = categoryTypes;
        this.authentication = authentication;
    }

    public CheckElementsView list(ClientRef client, String unitPath) {
        UnitUnderTest unit = findUnit(client, unitPath);
        List<CheckElementView> items = elements.findAllByUnit(client.id(), unit.id()).stream()
                .sorted(GermanOrder.comparator(item -> item.typeName().value()))
                .map(CheckElementService::view)
                .toList();
        return new CheckElementsView(unit.name().value(), unit.categoryName(), items);
    }

    public CheckElementView create(ClientRef client, String unitPath, String rawType, Number rawDefaultQuantity) {
        Validation validation = new Validation();
        String typeName = rawType == null ? null : rawType.strip();
        if (typeName == null || typeName.isEmpty()) validation.add("checkElementType", ErrorCodes.CHECK_ELEMENT_TYPE_REQUIRED);
        DefaultQuantity defaultQuantity = DefaultQuantity.from(rawDefaultQuantity, validation);
        validation.throwIfInvalid();

        UnitUnderTest unit = findUnit(client, unitPath);
        CategoryTypeAssignment assignment = categoryTypes.findByTypeNameKey(client.id(), unit.categoryId(),
                CheckElementTypeName.lookupKey(typeName))
                .orElseThrow(() -> typeUnknown());
        elements.findByTypeNameKey(client.id(), unit.id(), assignment.typeName().key()).ifPresent(existing -> {
            throw new de.oopexpert.checkit.domain.schema.CheckElementAlreadyExistsException();
        });
        return view(elements.create(client.id(), unit.id(), assignment, defaultQuantity,
                authentication.currentUser().username()));
    }

    public CheckElementView changeDefaultQuantity(ClientRef client, String unitPath, String typePath,
            Number rawDefaultQuantity, long version) {
        Validation validation = new Validation();
        DefaultQuantity defaultQuantity = DefaultQuantity.from(rawDefaultQuantity, validation);
        validation.throwIfInvalid();

        UnitUnderTest unit = findUnit(client, unitPath);
        CheckElement current = elements.findByTypeNameKey(client.id(), unit.id(), CheckElementTypeName.lookupKey(typePath))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CHECK_ELEMENT_NOT_FOUND));
        if (current.defaultQuantity().equals(defaultQuantity)) return view(current);
        if (current.version() != version) throw new VersionConflictException();
        return view(elements.changeDefaultQuantity(client.id(), current, defaultQuantity,
                authentication.currentUser().username(), version));
    }

    public void remove(ClientRef client, String unitPath, String typePath) {
        UnitUnderTest unit = findUnit(client, unitPath);
        CheckElement current = elements.findByTypeNameKey(client.id(), unit.id(), CheckElementTypeName.lookupKey(typePath))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CHECK_ELEMENT_NOT_FOUND));
        elements.delete(client.id(), current.id());
    }

    private UnitUnderTest findUnit(ClientRef client, String unitPath) {
        return units.findByNameKey(client.id(), UnitUnderTestName.lookupKey(unitPath))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.UNIT_UNDER_TEST_NOT_FOUND));
    }

    private static ValidationException typeUnknown() {
        return new ValidationException(List.of(new FieldError("checkElementType", ErrorCodes.CHECK_ELEMENT_TYPE_UNKNOWN)));
    }

    private static CheckElementView view(CheckElement element) {
        return new CheckElementView(element.typeName().value(), element.unit(), element.defaultQuantity().value(), element.version());
    }

    public record CheckElementView(String checkElementType, String unit, java.math.BigDecimal defaultQuantity, long version) { }
    public record CheckElementsView(String unitName, String categoryName, List<CheckElementView> items) { }
}
