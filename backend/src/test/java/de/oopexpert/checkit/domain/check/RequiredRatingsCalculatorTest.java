package de.oopexpert.checkit.domain.check;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.List;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.profile.QualityElement;
import de.oopexpert.checkit.domain.schema.CheckElement;

class RequiredRatingsCalculatorTest {
    @Test
    void recomputesExampleFiveSevenSevenTen() {
        RequiredRatingSource source = example();
        assertEquals(5, RequiredRatings.compute(source).ratings().size());

        source = withUnit(source, "WC 3", "Sanitär");
        assertEquals(7, RequiredRatings.compute(source).ratings().size());

        source = withAssignment(source, "Sanitär", "Fenster", "m²");
        assertEquals(7, RequiredRatings.compute(source).ratings().size());

        source = withQualityElement(source, "Sanitär", "Fenster", "geruchsfrei");
        assertEquals(10, RequiredRatings.compute(source).ratings().size());
    }

    @Test
    void keepsAllRowsForCollidingIdProducts() {
        // Legacy identifiers (2, 3, 6) and (1, 6, 6) have the same product; both distinct rows remain.
        var source = new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("WC 1", "Sanitär"),
                new RequiredRatingSource.Unit("WC 2", "Flur")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", "Geruch", null, 5),
                        new RequiredRatingSource.Assignment("Flur", "Sauberkeit", null, 5)),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", "Geruch", "Sauber"),
                        new RequiredRatingSource.QualityElement("Flur", "Sauberkeit", "Geruch")), List.of());
        var result = RequiredRatings.compute(source);
        assertEquals(2, result.ratings().size());
        assertEquals(List.of("WC 1", "WC 2"), result.ratings().stream()
                .map(RequiredRatings.RequiredRating::unitUnderTest).toList());
        assertEquals(List.of(), result.uncovered());
        assertEquals(List.of("unitUnderTest", "category", "checkElementType", "unit", "level", "qualityElementType", "defaultQuantity"),
                java.util.Arrays.stream(result.ratings().getFirst().getClass().getRecordComponents())
                        .map(java.lang.reflect.RecordComponent::getName).toList());
    }

    @Test
    void yieldsTwoRowsForTwoQualityElementsOfOneAssignment() {
        var source = new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("WC", "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", "Sauberkeit", "m²", 5)),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", "Sauberkeit", "Sauber"),
                        new RequiredRatingSource.QualityElement("Sanitär", "Sauberkeit", "Geruch")), List.of());
        assertEquals(2, RequiredRatings.compute(source).ratings().size());
    }

    @Test
    void listsUncoveredUnitsAlphabeticallyAndNeverAlsoCovered() {
        var source = new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("zulu", "Sanitär"),
                new RequiredRatingSource.Unit("Ähre", "Leer"), new RequiredRatingSource.Unit("Alpha", "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", "Sauberkeit", null, 5)),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", "Sauberkeit", "Sauber")), List.of());
        var result = RequiredRatings.compute(source);
        assertEquals(List.of("Alpha", "zulu"), result.ratings().stream()
                .map(RequiredRatings.RequiredRating::unitUnderTest).toList());
        assertEquals(List.of(new RequiredRatings.UncoveredUnit("Ähre", "Leer")), result.uncovered());
    }

    @Test
    void addsUnitAndDefaultQuantityOnlyWhenPresent() {
        var source = new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("WC", "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", "Sauberkeit", "m²", 5)),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", "Sauberkeit", "Sauber")),
                List.of(new RequiredRatingSource.CheckElement("WC", "Sauberkeit", new BigDecimal("8.125"))));
        assertEquals(new BigDecimal("8.125"), RequiredRatings.compute(source).ratings().getFirst().defaultQuantity());
        source = new RequiredRatingSource(source.units(), source.assignments(), source.qualityElements(),
                List.of(new RequiredRatingSource.CheckElement("WC", "Sauberkeit", null)));
        assertNull(RequiredRatings.compute(source).ratings().getFirst().defaultQuantity());
    }

    private static RequiredRatingSource example() {
        List<RequiredRatingSource.Unit> units = new java.util.ArrayList<>(List.of(
                new RequiredRatingSource.Unit("WC 1", "Sanitär"), new RequiredRatingSource.Unit("WC 2", "Sanitär"),
                new RequiredRatingSource.Unit("Flur EG", "Flur")));
        List<RequiredRatingSource.Assignment> assignments = new java.util.ArrayList<>(List.of(
                new RequiredRatingSource.Assignment("Sanitär", "Sauberkeit", null, 5),
                new RequiredRatingSource.Assignment("Sanitär", "Geruch", null, 5),
                new RequiredRatingSource.Assignment("Flur", "Sauberkeit", null, 5)));
        List<RequiredRatingSource.QualityElement> qualities = new java.util.ArrayList<>(List.of(
                new RequiredRatingSource.QualityElement("Sanitär", "Sauberkeit", "sichtbar sauber"),
                new RequiredRatingSource.QualityElement("Sanitär", "Geruch", "geruchsfrei"),
                new RequiredRatingSource.QualityElement("Flur", "Sauberkeit", "sichtbar sauber")));
        return new RequiredRatingSource(units, assignments, qualities, List.of());
    }
    private static RequiredRatingSource withUnit(RequiredRatingSource source, String name, String category) {
        var units = new java.util.ArrayList<>(source.units()); units.add(new RequiredRatingSource.Unit(name, category));
        return new RequiredRatingSource(units, source.assignments(), source.qualityElements(), source.checkElements());
    }
    private static RequiredRatingSource withAssignment(RequiredRatingSource source, String category, String type, String unit) {
        var assignments = new java.util.ArrayList<>(source.assignments());
        assignments.add(new RequiredRatingSource.Assignment(category, type, unit, 5));
        return new RequiredRatingSource(source.units(), assignments, source.qualityElements(), source.checkElements());
    }
    private static RequiredRatingSource withQualityElement(RequiredRatingSource source, String category, String type, String quality) {
        var qualities = new java.util.ArrayList<>(source.qualityElements());
        qualities.add(new RequiredRatingSource.QualityElement(category, type, quality));
        return new RequiredRatingSource(source.units(), source.assignments(), qualities, source.checkElements());
    }
}
