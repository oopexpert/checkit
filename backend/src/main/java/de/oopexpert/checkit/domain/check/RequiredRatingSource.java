package de.oopexpert.checkit.domain.check;

import java.util.List;
import java.math.BigDecimal;

/** Immutable, identifier-free input snapshot for calculating required ratings. */
public record RequiredRatingSource(List<Unit> units, List<Assignment> assignments,
        List<QualityElement> qualityElements, List<CheckElement> checkElements) {
    public RequiredRatingSource {
        units = List.copyOf(units);
        assignments = List.copyOf(assignments);
        qualityElements = List.copyOf(qualityElements);
        checkElements = List.copyOf(checkElements);
    }

    public record Unit(String name, String category) { }
    /** {@code level} is the order in which the item is asked within a unit (1 first), see {@link ItemOrder}. */
    public record Assignment(String category, String checkElementType, String unit, int level) { }
    public record QualityElement(String category, String checkElementType, String qualityElementType) { }
    public record CheckElement(String unitUnderTest, String checkElementType, BigDecimal defaultQuantity) { }
}
