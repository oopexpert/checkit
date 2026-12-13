package de.oopexpert.checkit.domain.release;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.util.List;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.profile.QualityElement;
import de.oopexpert.checkit.domain.profile.QualityElementType;

class ProfileContentTest {

    @Test
    void everyDraftFieldChangesTheDigest() {
        ProfileContent base = new ProfileContent(
                List.of(new ProfileContent.QualityElementType(1, "A")),
                List.of(new ProfileContent.QualityElement(2, 1, 3)));

        assertChanged(base, new ProfileContent(List.of(new ProfileContent.QualityElementType(11, "A")), base.qualityElements()));
        assertChanged(base, new ProfileContent(List.of(new ProfileContent.QualityElementType(1, "changed")), base.qualityElements()));
        assertChanged(base, new ProfileContent(base.qualityElementTypes(),
                List.of(new ProfileContent.QualityElement(12, 1, 3))));
        assertChanged(base, new ProfileContent(base.qualityElementTypes(),
                List.of(new ProfileContent.QualityElement(2, 11, 3))));
        assertChanged(base, new ProfileContent(base.qualityElementTypes(),
                List.of(new ProfileContent.QualityElement(2, 1, 4))));
    }

    @Test
    void rowOrderDoesNotChangeDigest() {
        ProfileContent first = new ProfileContent(List.of(), List.of(
                new ProfileContent.QualityElement(1, 2, 3), new ProfileContent.QualityElement(4, 5, 6)));
        ProfileContent reversed = new ProfileContent(List.of(), List.of(
                new ProfileContent.QualityElement(4, 5, 6), new ProfileContent.QualityElement(1, 2, 3)));
        assertEquals(ContentDigest.of(first), ContentDigest.of(reversed));
    }

    private static void assertChanged(ProfileContent before, ProfileContent after) {
        assertNotEquals(ContentDigest.of(before), ContentDigest.of(after));
    }
}
