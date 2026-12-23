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

        // Changed deliberately: v2 (F1.2) added the level, v3 (F1.3) dropped the check_elements section.
        // Was ea1d4f00... with v1 and fbc145bd... with v2; recomputed independently from the canonical text
        // "v3\ncategories\nV1:1;V3:A|B;\ncheck_element_types\nV1:2;V4:Type;N;\ncategorized_check_element_types\nunits_under_test\n".
        assertEquals("c6e93433e2a012eade5b150de11b8428fabcac573bb7f1a9f73d46d47743ae0b", digest);
        assertEquals(digest, ContentDigest.of(content));
        assertTrue(digest.matches("[0-9a-f]{64}"), digest);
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

        // v3 text recomputed independently; with the empty check_elements section of v2 it was d02df1f0...
        assertEquals("142a1b7cc69c0c1fc0cd45b047ac459327936de5e39fe806de75dce354a8068a", ContentDigest.of(content));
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
        assertEquals("v3", ContentDigest.SCHEMA_FORMAT);
        assertEquals("v1", ContentDigest.PROFILE_FORMAT);
    }

    @Test
    void checkElementsAreNotPartOfDigest() {
        SchemaContent base = assignmentSchema(7, 3);
        String digest = ContentDigest.of(base);
        var element = new SchemaContent.CheckElement(9, 8, 6, new BigDecimal("4"));

        assertEquals(digest, ContentDigest.of(withCheckElements(base, List.of(element))),
                "Hinzufuegen eines Pruefmerkmals aendert den Digest nicht");
        assertEquals(digest, ContentDigest.of(withCheckElements(withCheckElements(base, List.of(element)), List.of())),
                "Entfernen eines Pruefmerkmals aendert den Digest nicht");
        assertEquals(ContentDigest.of(withCheckElements(base, List.of(element))),
                ContentDigest.of(withCheckElements(base, List.of(new SchemaContent.CheckElement(9, 8, 6, new BigDecimal("5"))))),
                "Aendern der Standardmenge aendert den Digest nicht");
        assertEquals(ContentDigest.of(withCheckElements(base, List.of(element))),
                ContentDigest.of(withCheckElements(base, List.of(new SchemaContent.CheckElement(9, 8, 6, null)))),
                "Leeren der Standardmenge aendert den Digest nicht");
    }

    @Test
    void schemaFormatVersionIsPartOfHash() {
        SchemaContent content = assignmentSchema(7, 3);

        assertEquals(ContentDigest.of(content), ContentDigest.schemaDigest(content, ContentDigest.SCHEMA_FORMAT));
        assertNotEquals(ContentDigest.of(content), ContentDigest.schemaDigest(content, "v2"),
                "gleicher Inhalt, anderes Format: anderer Hash (alte und neue Digests nie verwechselbar)");
    }

    private static SchemaContent withCheckElements(SchemaContent base, List<SchemaContent.CheckElement> elements) {
        return new SchemaContent(base.categories(), base.checkElementTypes(), base.categorizedCheckElementTypes(),
                base.unitsUnderTest(), elements);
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
