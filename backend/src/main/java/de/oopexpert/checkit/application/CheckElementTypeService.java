package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckElementTypeRepositoryPort;
import de.oopexpert.checkit.domain.schema.CheckElementType;
import de.oopexpert.checkit.domain.schema.CheckElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Map;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class CheckElementTypeService {
    private final CheckElementTypeRepositoryPort repository;
    private final AuthenticationPort authentication;
    public CheckElementTypeService(CheckElementTypeRepositoryPort repository, AuthenticationPort authentication) {
        this.repository = repository; this.authentication = authentication;
    }
    public List<CheckElementTypeView> list(ClientRef client) {
        return repository.findAllByClient(client.id()).stream().sorted(GermanOrder.comparator(item -> item.name().value()))
                .map(CheckElementTypeService::view).toList();
    }
    public CheckElementTypeView create(ClientRef client, String rawName, String rawUnit) {
        CheckElementTypeName name = CheckElementTypeName.from(rawName);
        String unit = rawUnit == null ? null : rawUnit.strip();
        unit = unit == null || unit.codePoints().allMatch(codePoint -> Character.isWhitespace(codePoint) || Character.isSpaceChar(codePoint)) ? null : unit;
        if (unit != null && unit.codePointCount(0, unit.length()) > 20)
            throw new ValidationException(List.of(new FieldError("unit", ErrorCodes.UNIT_TOO_LONG, Map.of("max", 20))));
        if (repository.findByNameKey(client.id(), name.key()).isPresent()) throw new CheckElementTypeAlreadyExistsException();
        return view(repository.create(client.id(), name, unit, authentication.currentUser().username()));
    }
    public CheckElementTypeView find(ClientRef client, String pathName) {
        return repository.findByNameKey(client.id(), CheckElementTypeName.lookupKey(pathName))
                .map(CheckElementTypeService::view).orElseThrow(() -> new NotFoundException(ErrorCodes.CHECK_ELEMENT_TYPE_NOT_FOUND));
    }

    public void delete(ClientRef client, String pathName) {
        CheckElementType type = repository.findByNameKey(client.id(), CheckElementTypeName.lookupKey(pathName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CHECK_ELEMENT_TYPE_NOT_FOUND));
        ReferenceConflicts.deleteOrConflict(() -> repository.delete(client.id(), type.id()),
                () -> repository.findCategoryNamesUsing(client.id(), type.id()), ErrorCodes.CHECK_ELEMENT_TYPE_IN_USE, "CATEGORY");
    }

    public CheckElementTypeView update(ClientRef client, String pathName, String rawName, String rawUnit, long version) {
        CheckElementTypeName name = CheckElementTypeName.from(rawName);
        String unit = normalizeUnit(rawUnit);
        validateUnit(unit);
        CheckElementType current = repository.findByNameKey(client.id(), CheckElementTypeName.lookupKey(pathName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CHECK_ELEMENT_TYPE_NOT_FOUND));
        if (current.version() != version) throw new VersionConflictException();
        repository.findByNameKey(client.id(), name.key()).filter(other -> other.id() != current.id())
                .ifPresent(other -> { throw new CheckElementTypeAlreadyExistsException(); });
        if (current.name().value().equals(name.value()) && java.util.Objects.equals(current.unit(), unit)) return view(current);
        return view(repository.update(client.id(), current.id(), name, unit, authentication.currentUser().username(), version));
    }
    private static String normalizeUnit(String rawUnit) {
        if (rawUnit == null) return null;
        String unit = rawUnit.strip();
        return unit.codePoints().allMatch(codePoint -> Character.isWhitespace(codePoint) || Character.isSpaceChar(codePoint)) ? null : unit;
    }
    private static void validateUnit(String unit) {
        if (unit != null && unit.codePointCount(0, unit.length()) > 20)
            throw new ValidationException(List.of(new FieldError("unit", ErrorCodes.UNIT_TOO_LONG, Map.of("max", 20))));
    }
    private static CheckElementTypeView view(CheckElementType value) { return new CheckElementTypeView(value.name().value(), value.unit(), value.version()); }
    public record CheckElementTypeView(String name, String unit, long version) { }
}
