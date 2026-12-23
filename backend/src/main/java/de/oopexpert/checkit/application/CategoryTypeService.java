package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CategoryRepositoryPort;
import de.oopexpert.checkit.CategoryTypeRepositoryPort;
import de.oopexpert.checkit.CheckElementTypeRepositoryPort;
import de.oopexpert.checkit.domain.schema.Category;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.schema.CategoryTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.schema.CheckElementType;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.schema.Importance;
import de.oopexpert.checkit.domain.schema.Level;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.Validation;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class CategoryTypeService {
    private final CategoryTypeRepositoryPort categoryTypes;
    private final CategoryRepositoryPort categories;
    private final CheckElementTypeRepositoryPort checkElementTypes;
    private final AuthenticationPort authentication;

    public CategoryTypeService(CategoryTypeRepositoryPort categoryTypes, CategoryRepositoryPort categories,
            CheckElementTypeRepositoryPort checkElementTypes, AuthenticationPort authentication) {
        this.categoryTypes = categoryTypes;
        this.categories = categories;
        this.checkElementTypes = checkElementTypes;
        this.authentication = authentication;
    }

    public CategoryTypesView list(ClientRef client, String categoryPath) {
        Category category = findCategory(client, categoryPath);
        List<CategoryTypeView> items = categoryTypes.findAllByCategory(client.id(), category.id()).stream()
                .sorted(GermanOrder.comparator(item -> item.typeName().value()))
                .map(CategoryTypeService::view)
                .toList();
        return new CategoryTypesView(category.name().value(), items);
    }

    /** A missing level (null) is optional when assigning and means the standard level. */
    public CategoryTypeView assign(ClientRef client, String categoryPath, String rawType, Number rawImportance,
            Number rawLevel) {
        Validation validation = new Validation();
        String typeName = rawType == null ? null : rawType.strip();
        if (typeName == null || typeName.isEmpty()) validation.add("checkElementType", ErrorCodes.CHECK_ELEMENT_TYPE_REQUIRED);
        Importance importance = Importance.from(rawImportance, validation);
        Level level = rawLevel == null ? Level.standard() : Level.from(rawLevel, validation);
        validation.throwIfInvalid();

        Category category = findCategory(client, categoryPath);
        CheckElementType type = checkElementTypes.findByNameKey(client.id(), CheckElementTypeName.lookupKey(typeName))
                .orElseThrow(() -> new ValidationException(List.of(
                        new FieldError("checkElementType", ErrorCodes.CHECK_ELEMENT_TYPE_UNKNOWN))));
        categoryTypes.findByTypeNameKey(client.id(), category.id(), type.name().key()).ifPresent(existing -> {
            throw new CategoryTypeAlreadyExistsException();
        });
        return view(categoryTypes.create(client.id(), category.id(), type, importance, level,
                authentication.currentUser().username()));
    }

    /** Replaces the whole editable state (importance and level); both are required. */
    public CategoryTypeView change(ClientRef client, String categoryPath, String typePath,
            Number rawImportance, Number rawLevel, long version) {
        Validation validation = new Validation();
        Importance importance = Importance.from(rawImportance, validation);
        Level level = Level.from(rawLevel, validation);
        validation.throwIfInvalid();

        Category category = findCategory(client, categoryPath);
        CategoryTypeAssignment current = categoryTypes.findByTypeNameKey(client.id(), category.id(),
                CheckElementTypeName.lookupKey(typePath))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CATEGORY_TYPE_NOT_FOUND));
        if (current.importance().equals(importance) && current.level().equals(level)) return view(current);
        if (current.version() != version) throw new VersionConflictException();
        return view(categoryTypes.change(client.id(), current, importance, level,
                authentication.currentUser().username(), version));
    }

    public void remove(ClientRef client, String categoryPath, String typePath) {
        Category category = findCategory(client, categoryPath);
        CategoryTypeAssignment assignment = categoryTypes.findByTypeNameKey(client.id(), category.id(),
                CheckElementTypeName.lookupKey(typePath))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CATEGORY_TYPE_NOT_FOUND));

        ReferenceConflicts.deleteOrConflictByKind(() -> categoryTypes.delete(client.id(), assignment.id()), () -> {
            java.util.Map<String, List<String>> names = new java.util.LinkedHashMap<>();
            names.put("UNIT_UNDER_TEST", categoryTypes.findUnitNamesUsing(client.id(), assignment.id()));
            names.put("PROFILE", categoryTypes.findProfileNamesUsing(client.id(), assignment.id()));
            return names;
        }, ErrorCodes.CATEGORY_TYPE_IN_USE);
    }

    private Category findCategory(ClientRef client, String categoryPath) {
        return categories.findByNameKey(client.id(), CategoryName.lookupKey(categoryPath))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CATEGORY_NOT_FOUND));
    }

    private static CategoryTypeView view(CategoryTypeAssignment assignment) {
        return new CategoryTypeView(assignment.typeName().value(), assignment.unit(), assignment.importance().value(),
                assignment.level().value(), assignment.version());
    }

    public record CategoryTypeView(String name, String unit, int importance, int level, long version) { }
    public record CategoryTypesView(String categoryName, List<CategoryTypeView> items) { }
}
