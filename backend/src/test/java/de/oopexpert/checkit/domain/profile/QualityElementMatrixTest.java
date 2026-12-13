package de.oopexpert.checkit.domain.profile;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.schema.Category;

class QualityElementMatrixTest {
    @Test
    void matrixAndNestedCollectionsAreImmutableSnapshots() {
        List<String> selected = new ArrayList<>(List.of("Geruchsfrei"));
        List<QualityElementMatrix.Row> rows = new ArrayList<>(List.of(
                new QualityElementMatrix.Row("Sauberkeit", "Stück", selected)));
        List<QualityElementMatrix.Category> categories = new ArrayList<>(List.of(
                new QualityElementMatrix.Category("Sanitär", rows)));
        List<String> types = new ArrayList<>(List.of("Geruchsfrei"));

        QualityElementMatrix matrix = new QualityElementMatrix("Standard", types, categories);
        selected.clear();
        rows.clear();
        categories.clear();
        types.clear();

        assertEquals(List.of("Geruchsfrei"), matrix.qualityElementTypes());
        assertEquals(List.of("Sanitär"), matrix.categories().stream().map(QualityElementMatrix.Category::name).toList());
        assertEquals(List.of("Geruchsfrei"), matrix.categories().getFirst().rows().getFirst().selected());
        assertThrows(UnsupportedOperationException.class, () -> matrix.categories().clear());
    }
}
