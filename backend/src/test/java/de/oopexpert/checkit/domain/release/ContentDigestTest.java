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

        // Changed deliberately in F1.2: the schema format is now v2 (level added); was ea1d4f00... with v1.
        assertEquals("fbc145bd59ceacd67805e40a7b4616a2aebc10ed071e405b01826808b3174c96", digest);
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

    @Test
    void schemaDigestWithAssignmentIsFixedAndKeepsLevelAfterImportance() {
        SchemaContent content = assignmentSchema(7, 3);

        assertEquals("d02df1f07f495142babd9a78e6fa8cb8ab51214b496e6ab1784b4f5188705c5e", ContentDigest.of(content));
    }

    @Test
    void levelChangesSchemaDigest() {
        assertNotEquals(ContentDigest.of(assignmentSchema(7, 3)), ContentDigest.of(assignmentSchema(7, 4)),
                "Digest aendert sich bei anderer Ebene");
        assertNotEquals(ContentDigest.of(assignmentSchema(7, 3)), ContentDigest.of(assignmentSchema(8, 3)));
    }

    @Test
    void revertedLevelYieldsSameDigest() {
        String original = ContentDigest.of(assignmentSchema(7, 3));

        assertNotEquals(original, ContentDigest.of(assignmentSchema(7, 9)));
        assertEquals(original, ContentDigest.of(assignmentSchema(7, 3)));
    }

    @Test
    void profileDigestOfFixedContentIsByteIdenticalToHead() {
        ProfileContent content = new ProfileContent(
                List.of(new ProfileContent.QualityElementType(1, "Reinigung"), new ProfileContent.QualityElementType(2, "Sicht")),
                List.of(new ProfileContent.QualityElement(10, 1, 5), new ProfileContent.QualityElement(11, 2, 6)));

        // Value computed from the v1 canonical text before F1.2: stored profile digests must stay comparable forever.
        assertEquals("4fbc7a98a6edbb2e4fcf0a6a4e794c4dd297830f43dc40f249470c90ed334d55", ContentDigest.of(content));
    }

    @Test
    void schemaAndProfileFormatVersionsAreSeparate() {
        assertEquals("v2", ContentDigest.SCHEMA_FORMAT);
        assertEquals("v1", ContentDigest.PROFILE_FORMAT);
    }

    private static SchemaContent assignmentSchema(int importance, int level) {
        return new SchemaContent(List.of(new SchemaContent.Category(1, "Sanitaer")),
                List.of(new SchemaContent.CheckElementType(2, "Sauberkeit", "m2")),
                List.of(new SchemaContent.CategorizedCheckElementType(6, 1, 2, importance, level)),
                List.of(new SchemaContent.UnitUnderTest(8, 1, "WC")), List.of());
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
