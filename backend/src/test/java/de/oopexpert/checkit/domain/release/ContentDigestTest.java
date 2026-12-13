package de.oopexpert.checkit.domain.release;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.profile.QualityElementType;
import de.oopexpert.checkit.domain.schema.Category;
import de.oopexpert.checkit.domain.schema.CheckElement;
import de.oopexpert.checkit.domain.schema.CheckElementType;

class ContentDigestTest {

    @Test
    void digestIsStableAndContainsSixtyFourLowercaseHexCharacters() {
        SchemaContent content = schema("A|B", null, new BigDecimal("2.50"));
        String digest = ContentDigest.of(content);

        assertEquals("ea1d4f005cba3e3af6428a9d750e4b0abc1804a5f99dc30240f09b61b7e0bd38", digest);
        assertEquals(digest, ContentDigest.of(content));
        assertTrue(digest.matches("[0-9a-f]{64}"), digest);
    }

    @Test
    void decimalScaleDoesNotAffectDigest() {
        assertEquals(ContentDigest.of(schema("A", null, new BigDecimal("2.50"))),
                ContentDigest.of(schema("A", null, new BigDecimal("2.5"))));
    }

    @Test
    void nullAndEmptyTextHaveDifferentDigests() {
        assertNotEquals(ContentDigest.of(schema("A", null, null)), ContentDigest.of(schema("A", "", null)));
    }

    @Test
    void separatorsInTextDoNotShiftFieldBoundaries() {
        assertNotEquals(ContentDigest.of(schemaWithType("A;VB", "C")),
                ContentDigest.of(schemaWithType("A", "B;VC")));
    }

    @Test
    void schemaDigestDoesNotIncludeProfileContent() {
        SchemaContent schema = schema("A", null, null);
        String firstSchemaDigest = ContentDigest.of(schema);
        ProfileContent firstProfile = new ProfileContent(List.of(), List.of());
        ProfileContent changedProfile = new ProfileContent(List.of(new ProfileContent.QualityElementType(1, "different")), List.of());

        assertNotEquals(ContentDigest.of(firstProfile), ContentDigest.of(changedProfile));
        assertEquals(firstSchemaDigest, ContentDigest.of(schema));
    }

    private static SchemaContent schema(String categoryName, String unit, BigDecimal defaultQuantity) {
        return new SchemaContent(List.of(new SchemaContent.Category(1, categoryName)),
                List.of(new SchemaContent.CheckElementType(2, "Type", unit)),
                List.of(), List.of(), List.of(new SchemaContent.CheckElement(3, 4, 5, defaultQuantity)));
    }

    private static SchemaContent schemaWithType(String name, String unit) {
        return new SchemaContent(List.of(), List.of(new SchemaContent.CheckElementType(2, name, unit)),
                List.of(), List.of(), List.of());
    }
}
