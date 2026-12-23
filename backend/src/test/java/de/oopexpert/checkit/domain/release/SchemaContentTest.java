package de.oopexpert.checkit.domain.release;

import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.schema.Category;
import de.oopexpert.checkit.domain.schema.CheckElement;
import de.oopexpert.checkit.domain.schema.CheckElementType;
import de.oopexpert.checkit.domain.schema.UnitUnderTest;

class SchemaContentTest {

    @Test
    void everyDraftFieldChangesTheDigest() {
        SchemaContent base = content(
                List.of(new SchemaContent.Category(1, "A")),
                List.of(new SchemaContent.CheckElementType(2, "B", "cm")),
                List.of(new SchemaContent.CategorizedCheckElementType(3, 1, 2, 4, 5)),
                List.of(new SchemaContent.UnitUnderTest(4, 1, "C")),
                List.of(new SchemaContent.CheckElement(5, 4, 3, new BigDecimal("2.5"))));

        assertChanged(base, content(List.of(new SchemaContent.Category(11, "A")), base.checkElementTypes(),
                base.categorizedCheckElementTypes(), base.unitsUnderTest(), base.checkElements()));
        assertChanged(base, content(List.of(new SchemaContent.Category(1, "changed")), base.checkElementTypes(),
                base.categorizedCheckElementTypes(), base.unitsUnderTest(), base.checkElements()));
        assertChanged(base, content(base.categories(), List.of(new SchemaContent.CheckElementType(12, "B", "cm")),
                base.categorizedCheckElementTypes(), base.unitsUnderTest(), base.checkElements()));
        assertChanged(base, content(base.categories(), List.of(new SchemaContent.CheckElementType(2, "changed", "cm")),
                base.categorizedCheckElementTypes(), base.unitsUnderTest(), base.checkElements()));
        assertChanged(base, content(base.categories(), List.of(new SchemaContent.CheckElementType(2, "B", "mm")),
                base.categorizedCheckElementTypes(), base.unitsUnderTest(), base.checkElements()));
        assertChanged(base, content(base.categories(), base.checkElementTypes(),
                List.of(new SchemaContent.CategorizedCheckElementType(13, 1, 2, 4, 5)), base.unitsUnderTest(), base.checkElements()));
        assertChanged(base, content(base.categories(), base.checkElementTypes(),
                List.of(new SchemaContent.CategorizedCheckElementType(3, 11, 2, 4, 5)), base.unitsUnderTest(), base.checkElements()));
        assertChanged(base, content(base.categories(), base.checkElementTypes(),
                List.of(new SchemaContent.CategorizedCheckElementType(3, 1, 12, 4, 5)), base.unitsUnderTest(), base.checkElements()));
        assertChanged(base, content(base.categories(), base.checkElementTypes(),
                List.of(new SchemaContent.CategorizedCheckElementType(3, 1, 2, 5, 5)), base.unitsUnderTest(), base.checkElements()));
        assertChanged(base, content(base.categories(), base.checkElementTypes(),
                List.of(new SchemaContent.CategorizedCheckElementType(3, 1, 2, 4, 6)), base.unitsUnderTest(), base.checkElements()));
        assertChanged(base, content(base.categories(), base.checkElementTypes(), base.categorizedCheckElementTypes(),
                List.of(new SchemaContent.UnitUnderTest(14, 1, "C")), base.checkElements()));
        assertChanged(base, content(base.categories(), base.checkElementTypes(), base.categorizedCheckElementTypes(),
                List.of(new SchemaContent.UnitUnderTest(4, 11, "C")), base.checkElements()));
        assertChanged(base, content(base.categories(), base.checkElementTypes(), base.categorizedCheckElementTypes(),
                List.of(new SchemaContent.UnitUnderTest(4, 1, "changed")), base.checkElements()));
        assertChanged(base, content(base.categories(), base.checkElementTypes(), base.categorizedCheckElementTypes(), base.unitsUnderTest(),
                List.of(new SchemaContent.CheckElement(15, 4, 3, new BigDecimal("2.5")))));
        assertChanged(base, content(base.categories(), base.checkElementTypes(), base.categorizedCheckElementTypes(), base.unitsUnderTest(),
                List.of(new SchemaContent.CheckElement(5, 14, 3, new BigDecimal("2.5")))));
        assertChanged(base, content(base.categories(), base.checkElementTypes(), base.categorizedCheckElementTypes(), base.unitsUnderTest(),
                List.of(new SchemaContent.CheckElement(5, 4, 13, new BigDecimal("2.5")))));
        assertChanged(base, content(base.categories(), base.checkElementTypes(), base.categorizedCheckElementTypes(), base.unitsUnderTest(),
                List.of(new SchemaContent.CheckElement(5, 4, 3, new BigDecimal("3")))));
    }

    @Test
    void rowOrderDoesNotChangeDigest() {
        SchemaContent first = content(List.of(new SchemaContent.Category(1, "A"), new SchemaContent.Category(2, "B")),
                List.of(), List.of(), List.of(), List.of());
        SchemaContent reversed = content(List.of(new SchemaContent.Category(2, "B"), new SchemaContent.Category(1, "A")),
                List.of(), List.of(), List.of(), List.of());
        assertChangedEqual(first, reversed);
    }

    private static SchemaContent content(List<SchemaContent.Category> categories,
                                         List<SchemaContent.CheckElementType> types,
                                         List<SchemaContent.CategorizedCheckElementType> assignments,
                                         List<SchemaContent.UnitUnderTest> units,
                                         List<SchemaContent.CheckElement> elements) {
        return new SchemaContent(categories, types, assignments, units, elements);
    }

    private static void assertChanged(SchemaContent before, SchemaContent after) {
        assertNotEquals(ContentDigest.of(before), ContentDigest.of(after));
    }

    private static void assertChangedEqual(SchemaContent first, SchemaContent second) {
        org.junit.jupiter.api.Assertions.assertEquals(ContentDigest.of(first), ContentDigest.of(second));
    }
}
