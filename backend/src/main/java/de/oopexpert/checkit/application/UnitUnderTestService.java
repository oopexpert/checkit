package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CategoryRepositoryPort;
import de.oopexpert.checkit.UnitUnderTestRepositoryPort;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.schema.UnitUnderTest;
import de.oopexpert.checkit.domain.schema.UnitUnderTestAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.UnitUnderTestName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Map;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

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
        if (rawCategory == null || rawCategory.isBlank()) throw fieldError(ErrorCodes.CATEGORY_REQUIRED);
        var category = categories.findByNameKey(client.id(), UnitUnderTestName.lookupKey(rawCategory))
                .orElseThrow(() -> fieldError(ErrorCodes.CATEGORY_UNKNOWN));
        if (repository.findByNameKey(client.id(), name.key()).isPresent()) throw new UnitUnderTestAlreadyExistsException();
        return view(repository.create(client.id(), category.id(), name, authentication.currentUser().username()));
    }
    public UnitUnderTestView find(ClientRef client, String pathName) {
        return repository.findByNameKey(client.id(), UnitUnderTestName.lookupKey(pathName)).map(UnitUnderTestService::view)
                .orElseThrow(() -> new NotFoundException(ErrorCodes.UNIT_UNDER_TEST_NOT_FOUND));
    }
    public UnitUnderTestView rename(ClientRef client, String pathName, String rawName, long expectedVersion) {
        UnitUnderTestName name = UnitUnderTestName.from(rawName);
        UnitUnderTest current = repository.findByNameKey(client.id(), UnitUnderTestName.lookupKey(pathName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.UNIT_UNDER_TEST_NOT_FOUND));
        if (current.name().value().equals(name.value())) return view(current);
        if (current.version() != expectedVersion) throw new VersionConflictException();
        repository.findByNameKey(client.id(), name.key()).filter(other -> other.id() != current.id())
                .ifPresent(other -> { throw new UnitUnderTestAlreadyExistsException(); });
        return view(repository.rename(client.id(), current.id(), name, authentication.currentUser().username(), expectedVersion));
    }
    public void delete(ClientRef client, String pathName) {
        UnitUnderTest current = repository.findByNameKey(client.id(), UnitUnderTestName.lookupKey(pathName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.UNIT_UNDER_TEST_NOT_FOUND));
        repository.deleteWithCheckElements(client.id(), current.id());
    }
    private static ValidationException fieldError(String code) {
        return new ValidationException(List.of(new FieldError("category", code)), ErrorCodes.VALIDATION_FAILED);
    }
    private static UnitUnderTestView view(UnitUnderTest item) {
        return new UnitUnderTestView(item.name().value(), item.categoryName(), item.version());
    }
    public record UnitUnderTestView(String name, String category, long version) { }
}
