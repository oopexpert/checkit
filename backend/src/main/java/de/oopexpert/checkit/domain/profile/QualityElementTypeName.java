package de.oopexpert.checkit.domain.profile;

import java.util.List;
import de.oopexpert.checkit.domain.shared.SchemaNameRules;

public record QualityElementTypeName(String value, String key) {
    public static QualityElementTypeName from(String raw) {
        String value = SchemaNameRules.validate(raw, List.of());
        return new QualityElementTypeName(value, SchemaNameRules.lookupKey(value));
    }

    public static String lookupKey(String raw) {
        return SchemaNameRules.lookupKey(raw);
    }

    /** Reconstitutes a name already validated and persisted by the application. */
    public static QualityElementTypeName rehydrate(String value, String key) {
        return new QualityElementTypeName(value, key);
    }
}
