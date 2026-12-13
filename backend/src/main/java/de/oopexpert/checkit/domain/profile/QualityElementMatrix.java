package de.oopexpert.checkit.domain.profile;

import java.util.List;

/** Immutable full-profile matrix, including categories without assignments. */
public record QualityElementMatrix(String profileName, List<String> qualityElementTypes, List<Category> categories) {
    public QualityElementMatrix {
        qualityElementTypes = List.copyOf(qualityElementTypes);
        categories = List.copyOf(categories);
    }

    public record Category(String name, List<Row> rows) {
        public Category { rows = List.copyOf(rows); }
    }

    public record Row(String checkElementType, String unit, List<String> selected) {
        public Row { selected = List.copyOf(selected); }
    }
}
