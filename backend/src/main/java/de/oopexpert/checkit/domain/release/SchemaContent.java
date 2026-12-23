package de.oopexpert.checkit.domain.release;

import java.math.BigDecimal;
import java.util.List;

public record SchemaContent(
        List<Category> categories,
        List<CheckElementType> checkElementTypes,
        List<CategorizedCheckElementType> categorizedCheckElementTypes,
        List<UnitUnderTest> unitsUnderTest,
        List<CheckElement> checkElements) {

    public SchemaContent {
        categories = List.copyOf(categories);
        checkElementTypes = List.copyOf(checkElementTypes);
        categorizedCheckElementTypes = List.copyOf(categorizedCheckElementTypes);
        unitsUnderTest = List.copyOf(unitsUnderTest);
        checkElements = List.copyOf(checkElements);
    }

    public record Category(long id, String name) { }

    public record CheckElementType(long id, String name, String unit) { }

    public record CategorizedCheckElementType(long id, long categoryId, long checkElementTypeId, int importance, int level) { }

    public record UnitUnderTest(long id, long categoryId, String name) { }

    public record CheckElement(long id, long unitUnderTestId, long categorizedCheckElementTypeId, BigDecimal defaultQuantity) { }
}
