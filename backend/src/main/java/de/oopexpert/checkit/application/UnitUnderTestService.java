package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CategoryRepositoryPort;
import de.oopexpert.checkit.UnitUnderTestRepositoryPort;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.FieldError;
import de.oopexpert.checkit.domain.UnitUnderTest;
import de.oopexpert.checkit.domain.UnitUnderTestAlreadyExistsException;
import de.oopexpert.checkit.domain.UnitUnderTestName;
import de.oopexpert.checkit.domain.ValidationException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Map;

@Injectable
public class UnitUnderTestService {
    private final UnitUnderTestRepositoryPort repository;
    private final CategoryRepositoryPort categories;
    private final AuthenticationPort authentication;
    public UnitUnderTestService(UnitUnderTestRepositoryPort repository, CategoryRepositoryPort categories,
            AuthenticationPort authentication) {
        this.repository = repository; this.categories = categories; this.authentication = authentication;
    }
    public List<UnitUnderTestView> list(ClientRef client) {
        return repository.findAllByClient(client.id()).stream()
                .sorted(GermanOrder.comparator(item -> item.name().value())).map(UnitUnderTestService::view).toList();
    }
    public UnitUnderTestView create(ClientRef client, String rawName, String rawCategory) {
        UnitUnderTestName name = UnitUnderTestName.from(rawName);
        if (rawCategory == null || rawCategory.isBlank()) throw fieldError("CATEGORY_REQUIRED");
        var category = categories.findByNameKey(client.id(), UnitUnderTestName.lookupKey(rawCategory))
                .orElseThrow(() -> fieldError("CATEGORY_UNKNOWN"));
        if (repository.findByNameKey(client.id(), name.key()).isPresent()) throw new UnitUnderTestAlreadyExistsException();
        return view(repository.create(client.id(), category.id(), name, authentication.currentUser().username()));
    }
    private static ValidationException fieldError(String code) {
        return new ValidationException(List.of(new FieldError("category", code)), "VALIDATION_FAILED");
    }
    private static UnitUnderTestView view(UnitUnderTest item) {
        return new UnitUnderTestView(item.name().value(), item.categoryName(), item.version());
    }
    public record UnitUnderTestView(String name, String category, long version) { }
}
