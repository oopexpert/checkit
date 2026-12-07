package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckElementTypeRepositoryPort;
import de.oopexpert.checkit.domain.CheckElementType;
import de.oopexpert.checkit.domain.CheckElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.CheckElementTypeName;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.FieldError;
import de.oopexpert.checkit.domain.ValidationException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Map;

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
            throw new ValidationException(List.of(new FieldError("unit", "UNIT_TOO_LONG", Map.of("max", 20))));
        if (repository.findByNameKey(client.id(), name.key()).isPresent()) throw new CheckElementTypeAlreadyExistsException();
        return view(repository.create(client.id(), name, unit, authentication.currentUser().username()));
    }
    private static CheckElementTypeView view(CheckElementType value) { return new CheckElementTypeView(value.name().value(), value.unit(), value.version()); }
    public record CheckElementTypeView(String name, String unit, long version) { }
}
