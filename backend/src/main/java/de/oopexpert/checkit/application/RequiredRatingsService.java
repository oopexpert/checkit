package de.oopexpert.checkit.application;

import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.RequiredRatingSourcePort;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.checkit.domain.check.RequiredRatings;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class RequiredRatingsService {
    private final CheckProfileRepositoryPort profiles;
    private final RequiredRatingSourcePort source;

    public RequiredRatingsService(CheckProfileRepositoryPort profiles, RequiredRatingSourcePort source) {
        this.profiles = profiles;
        this.source = source;
    }

    public View calculate(ClientRef client, String profileName) {
        var profile = profiles.findByNameKey(client.id(), CheckProfileName.lookupKey(profileName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND));
        RequiredRatings result = RequiredRatings.compute(source.load(client.id(), profile.id()));
        Map<String, List<RequiredRatings.RequiredRating>> ratingsByUnit = new LinkedHashMap<>();
        for (var rating : result.ratings()) {
            ratingsByUnit.computeIfAbsent(rating.unitUnderTest(), ignored -> new ArrayList<>()).add(rating);
        }
        List<Group> groups = ratingsByUnit.entrySet().stream()
                .sorted(GermanOrder.comparator(java.util.Map.Entry::getKey))
                .map(entry -> new Group(entry.getKey(), entry.getValue().getFirst().category(), entry.getValue().stream()
                        .sorted(GermanOrder.comparator(RequiredRatings.RequiredRating::checkElementType)
                                .thenComparing(GermanOrder.comparator(RequiredRatings.RequiredRating::qualityElementType)))
                        .map(rating -> new Rating(rating.checkElementType(), rating.unit(), rating.qualityElementType(), rating.defaultQuantity()))
                        .toList()))
                .toList();
        List<RequiredRatings.UncoveredUnit> uncovered = result.uncovered().stream()
                .sorted(GermanOrder.comparator(RequiredRatings.UncoveredUnit::name)).toList();
        return new View(new ProfileView(profile.name().value()), result.ratings().size(), groups, uncovered);
    }

    public record View(ProfileView profile, int total, List<Group> groups, List<RequiredRatings.UncoveredUnit> uncoveredUnitsUnderTest) {
        public View {
            groups = List.copyOf(groups);
            uncoveredUnitsUnderTest = List.copyOf(uncoveredUnitsUnderTest);
        }
    }
    public record ProfileView(String name) { }
    public record Group(String unitUnderTest, String category, List<Rating> ratings) {
        public Group { ratings = List.copyOf(ratings); }
    }
    public record Rating(String checkElementType, String unit, String qualityElementType, java.math.BigDecimal defaultQuantity) { }
}
