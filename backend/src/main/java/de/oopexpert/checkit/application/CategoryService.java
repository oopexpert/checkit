package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CategoryRepositoryPort;
import de.oopexpert.checkit.domain.schema.Category;
import de.oopexpert.checkit.domain.schema.CategoryAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class CategoryService {
    private final CategoryRepositoryPort categories;
    private final AuthenticationPort authentication;

    public CategoryService(CategoryRepositoryPort categories, AuthenticationPort authentication) {
        this.categories = categories;
        this.authentication = authentication;
    }

    public List<CategoryView> list(ClientRef client) {
        return categories.findAllByClient(client.id()).stream()
                .sorted(GermanOrder.comparator(category -> category.name().value()))
                .map(CategoryService::view)
                .toList();
    }

    public CategoryView create(ClientRef client, String rawName) {
        CategoryName name = CategoryName.from(rawName);
        if (categories.findByNameKey(client.id(), name.key()).isPresent()) {
            throw new CategoryAlreadyExistsException();
        }
        Category created = categories.create(client.id(), name, authentication.currentUser().username());
        return view(created);
    }

    public CategoryView find(ClientRef client, String pathName) {
        return categories.findByNameKey(client.id(), CategoryName.lookupKey(pathName)).map(CategoryService::view)
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CATEGORY_NOT_FOUND));
    }

    public CategoryView rename(ClientRef client, String pathName, String rawName, long expectedVersion) {
        CategoryName name = CategoryName.from(rawName);
        Category current = categories.findByNameKey(client.id(), CategoryName.lookupKey(pathName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CATEGORY_NOT_FOUND));
        if (current.name().value().equals(name.value())) return view(current);
        if (current.version() != expectedVersion) throw new VersionConflictException();
        categories.findByNameKey(client.id(), name.key()).filter(other -> other.id() != current.id())
                .ifPresent(other -> { throw new CategoryAlreadyExistsException(); });
        return view(categories.rename(client.id(), current.id(), name, authentication.currentUser().username(), expectedVersion));
    }

    public void delete(ClientRef client, String categoryPath) {
        Category category = categories.findByNameKey(client.id(), CategoryName.lookupKey(categoryPath))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CATEGORY_NOT_FOUND));
        ReferenceConflicts.deleteOrConflictByKind(() -> categories.deleteWithAssignments(client.id(), category.id()), () -> {
            java.util.Map<String, List<String>> names = new java.util.LinkedHashMap<>();
            names.put("UNIT_UNDER_TEST", categories.findUnitNamesUsing(client.id(), category.id()));
            names.put("PROFILE", categories.findProfileNamesUsing(client.id(), category.id()));
            return names;
        }, ErrorCodes.CATEGORY_IN_USE);
    }

    private static CategoryView view(Category category) {
        return new CategoryView(category.name().value(), category.version());
    }

    public record CategoryView(String name, long version) { }
}
