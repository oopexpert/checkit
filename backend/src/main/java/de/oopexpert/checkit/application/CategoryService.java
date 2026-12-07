package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CategoryRepositoryPort;
import de.oopexpert.checkit.domain.Category;
import de.oopexpert.checkit.domain.CategoryAlreadyExistsException;
import de.oopexpert.checkit.domain.CategoryName;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;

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

    private static CategoryView view(Category category) {
        return new CategoryView(category.name().value(), category.version());
    }

    public record CategoryView(String name, long version) { }
}
