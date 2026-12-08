package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CategoryRepositoryPort;
import de.oopexpert.checkit.CategoryTypeRepositoryPort;
import de.oopexpert.checkit.CheckElementTypeRepositoryPort;
import de.oopexpert.checkit.domain.Category;
import de.oopexpert.checkit.domain.CategoryName;
import de.oopexpert.checkit.domain.CategoryTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.CheckElementType;
import de.oopexpert.checkit.domain.CheckElementTypeName;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.FieldError;
import de.oopexpert.checkit.domain.Importance;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.ReferenceRestrictedException;
import de.oopexpert.checkit.domain.Validation;
import de.oopexpert.checkit.domain.ValidationException;
import de.oopexpert.checkit.domain.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;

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

    public CategoryTypeView assign(ClientRef client, String categoryPath, String rawType, Number rawImportance) {
        Validation validation = new Validation();
        String typeName = rawType == null ? null : rawType.strip();
        if (typeName == null || typeName.isEmpty()) validation.add("checkElementType", "CHECK_ELEMENT_TYPE_REQUIRED");
        Importance importance = Importance.from(rawImportance, validation);
        validation.throwIfInvalid();

        Category category = findCategory(client, categoryPath);
        CheckElementType type = checkElementTypes.findByNameKey(client.id(), CheckElementTypeName.lookupKey(typeName))
                .orElseThrow(() -> new ValidationException(List.of(
                        new FieldError("checkElementType", "CHECK_ELEMENT_TYPE_UNKNOWN"))));
        categoryTypes.findByTypeNameKey(client.id(), category.id(), type.name().key()).ifPresent(existing -> {
            throw new CategoryTypeAlreadyExistsException();
        });
        return view(categoryTypes.create(client.id(), category.id(), type, importance,
                authentication.currentUser().username()));
    }

    public CategoryTypeView changeImportance(ClientRef client, String categoryPath, String typePath,
            Number rawImportance, long version) {
        Validation validation = new Validation();
        Importance importance = Importance.from(rawImportance, validation);
        validation.throwIfInvalid();

        Category category = findCategory(client, categoryPath);
        CategoryTypeAssignment current = categoryTypes.findByTypeNameKey(client.id(), category.id(),
                CheckElementTypeName.lookupKey(typePath))
                .orElseThrow(() -> new NotFoundException("CATEGORY_TYPE_NOT_FOUND"));
        if (current.importance().equals(importance)) return view(current);
        if (current.version() != version) throw new VersionConflictException();
        return view(categoryTypes.changeImportance(client.id(), current, importance,
                authentication.currentUser().username(), version));
    }

    public void remove(ClientRef client, String categoryPath, String typePath) {
        Category category = findCategory(client, categoryPath);
        CategoryTypeAssignment assignment = categoryTypes.findByTypeNameKey(client.id(), category.id(),
                CheckElementTypeName.lookupKey(typePath))
                .orElseThrow(() -> new NotFoundException("CATEGORY_TYPE_NOT_FOUND"));

        for (int attempt = 0; attempt < 2; attempt++) {
            try {
                categoryTypes.delete(client.id(), assignment.id());
                return;
            } catch (ReferenceRestrictedException blocked) {
                List<String> names = categoryTypes.findUnitNamesUsing(client.id(), assignment.id());
                if (!names.isEmpty() || attempt == 1) {
                    throw ReferenceConflicts.of("CATEGORY_TYPE_IN_USE", "UNIT_UNDER_TEST", names);
                }
            }
        }
    }

    private Category findCategory(ClientRef client, String categoryPath) {
        return categories.findByNameKey(client.id(), CategoryName.lookupKey(categoryPath))
                .orElseThrow(() -> new NotFoundException("CATEGORY_NOT_FOUND"));
    }

    private static CategoryTypeView view(CategoryTypeAssignment assignment) {
        return new CategoryTypeView(assignment.typeName().value(), assignment.unit(), assignment.importance().value(),
                assignment.version());
    }

    public record CategoryTypeView(String name, String unit, int importance, long version) { }
    public record CategoryTypesView(String categoryName, List<CategoryTypeView> items) { }
}
