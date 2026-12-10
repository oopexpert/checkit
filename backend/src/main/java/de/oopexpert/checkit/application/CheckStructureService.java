package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckRepositoryPort;
import de.oopexpert.checkit.ReleaseRequiredRatingSourcePort;
import de.oopexpert.checkit.domain.Check;
import de.oopexpert.checkit.domain.CheckScope;
import de.oopexpert.checkit.domain.CheckStructure;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.ClientRole;
import de.oopexpert.checkit.domain.NaturalNameOrder;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.RequiredRatings;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Injectable
public class CheckStructureService {
    private final CheckRepositoryPort checks;
    private final ReleaseRequiredRatingSourcePort source;
    private final AuthenticationPort authentication;

    public CheckStructureService(CheckRepositoryPort checks, ReleaseRequiredRatingSourcePort source, AuthenticationPort authentication) {
        this.checks = checks;
        this.source = source;
        this.authentication = authentication;
    }

    public View get(ClientRef client, String rawCheckId) {
        UUID checkId = parseCheckId(rawCheckId);
        String username = authentication.currentUser().username();
        CheckScope scope = new CheckScope(client.id(), client.role() == ClientRole.MANAGER ? null : username);
        Check check = checks.find(scope, checkId).orElseThrow(() -> new NotFoundException("CHECK_NOT_FOUND"));
        RequiredRatings required = RequiredRatings.compute(source.load(client.id(), checkId, scope.owner()));
        CheckStructure structure = structure(required);
        return new View(check, client.role() == ClientRole.MANAGER ? check.createdBy() : null, structure,
                structure.units().size(), structure.units().stream().mapToInt(unit -> unit.items().size()).sum(), required.ratings().size());
    }

    private static UUID parseCheckId(String rawCheckId) {
        try {
            UUID parsed = UUID.fromString(rawCheckId);
            if (!parsed.toString().equalsIgnoreCase(rawCheckId)) throw new IllegalArgumentException("non-canonical UUID");
            return parsed;
        } catch (IllegalArgumentException | NullPointerException invalidId) {
            throw new NotFoundException("CHECK_NOT_FOUND");
        }
    }

    private static CheckStructure structure(RequiredRatings required) {
        Map<String, List<RequiredRatings.RequiredRating>> byUnit = new LinkedHashMap<>();
        for (var rating : required.ratings()) byUnit.computeIfAbsent(rating.unitUnderTest(), ignored -> new ArrayList<>()).add(rating);
        List<CheckStructure.Unit> units = byUnit.entrySet().stream().map(entry -> {
            List<RequiredRatings.RequiredRating> ratings = entry.getValue();
            String category = ratings.getFirst().category();
            Map<String, List<RequiredRatings.RequiredRating>> byItem = new LinkedHashMap<>();
            for (var rating : ratings) byItem.computeIfAbsent(rating.checkElementType(), ignored -> new ArrayList<>()).add(rating);
            List<CheckStructure.Item> items = byItem.entrySet().stream().map(item -> {
                RequiredRatings.RequiredRating first = item.getValue().getFirst();
                List<String> qualityNames = item.getValue().stream().map(RequiredRatings.RequiredRating::qualityElementType)
                        .sorted(NaturalNameOrder.comparator()).toList();
                return new CheckStructure.Item(first.checkElementType(), first.unit(), first.defaultQuantity(), qualityNames);
            }).sorted((left, right) -> NaturalNameOrder.compare(left.checkElementType(), right.checkElementType())).toList();
            return new CheckStructure.Unit(entry.getKey(), category, items);
        }).sorted((left, right) -> NaturalNameOrder.compare(left.name(), right.name())).toList();
        return new CheckStructure(units);
    }

    public record View(Check check, String createdBy, CheckStructure structure, int totalUnits, int totalItems, int totalRatings) { }
}
