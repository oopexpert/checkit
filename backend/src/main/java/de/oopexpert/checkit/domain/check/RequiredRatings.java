package de.oopexpert.checkit.domain.check;

import java.text.Collator;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Comparator;
import java.util.Locale;
import de.oopexpert.checkit.domain.profile.QualityElement;
import de.oopexpert.checkit.domain.schema.DefaultQuantity;

/** Pure calculation of the ratings implied by a current schema/profile snapshot. */
public record RequiredRatings(List<RequiredRating> ratings, List<UncoveredUnit> uncovered) {
    public RequiredRatings {
        ratings = List.copyOf(ratings);
        uncovered = List.copyOf(uncovered);
    }

    public static RequiredRatings compute(RequiredRatingSource source) {
        Map<AssignmentKey, List<RequiredRatingSource.QualityElement>> qualityByAssignment = new HashMap<>();
        for (var qualityElement : source.qualityElements()) {
            qualityByAssignment.computeIfAbsent(new AssignmentKey(qualityElement.category(), qualityElement.checkElementType()),
                    ignored -> new ArrayList<>()).add(qualityElement);
        }
        Map<CheckKey, BigDecimal> defaultQuantities = new HashMap<>();
        for (var checkElement : source.checkElements()) {
            if (checkElement.defaultQuantity() != null) {
                defaultQuantities.put(new CheckKey(checkElement.unitUnderTest(), checkElement.checkElementType()),
                        DefaultQuantity.rehydrate(checkElement.defaultQuantity()).value());
            }
        }

        List<RequiredRating> ratings = new ArrayList<>();
        List<UncoveredUnit> uncovered = new ArrayList<>();
        for (var unit : source.units()) {
            int before = ratings.size();
            for (var assignment : source.assignments()) {
                if (!assignment.category().equals(unit.category())) continue;
                for (var qualityElement : qualityByAssignment.getOrDefault(
                        new AssignmentKey(assignment.category(), assignment.checkElementType()), List.of())) {
                    ratings.add(new RequiredRating(unit.name(), unit.category(), assignment.checkElementType(), assignment.unit(),
                            assignment.level(), qualityElement.qualityElementType(), defaultQuantities.get(new CheckKey(unit.name(), assignment.checkElementType()))));
                }
            }
            if (ratings.size() == before) uncovered.add(new UncoveredUnit(unit.name(), unit.category()));
        }
        ratings.sort(Comparator.comparing(RequiredRating::unitUnderTest, germanOrder())
                .thenComparing(RequiredRating::checkElementType, germanOrder())
                .thenComparing(RequiredRating::qualityElementType, germanOrder()));
        uncovered.sort(Comparator.comparing(UncoveredUnit::name, germanOrder()));
        return new RequiredRatings(ratings, uncovered);
    }

    private static Comparator<String> germanOrder() {
        Collator german = Collator.getInstance(Locale.GERMAN);
        german.setStrength(Collator.SECONDARY);
        return (left, right) -> {
            int result = german.compare(left, right);
            return result == 0 ? String.CASE_INSENSITIVE_ORDER.compare(left, right) : result;
        };
    }

    public record RequiredRating(String unitUnderTest, String category, String checkElementType, String unit,
            int level, String qualityElementType, BigDecimal defaultQuantity) { }
    public record UncoveredUnit(String name, String category) { }
    private record AssignmentKey(String category, String checkElementType) { }
    private record CheckKey(String unitUnderTest, String checkElementType) { }
}
