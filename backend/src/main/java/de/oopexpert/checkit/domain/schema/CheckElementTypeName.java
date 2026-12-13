package de.oopexpert.checkit.domain.schema;

import java.util.List;
import de.oopexpert.checkit.domain.shared.SchemaNameRules;

public record CheckElementTypeName(String value, String key) {
    public static CheckElementTypeName from(String raw) {
        String value = SchemaNameRules.validate(raw, List.of("new"));
        return new CheckElementTypeName(value, SchemaNameRules.lookupKey(value));
    }

    public static String lookupKey(String raw) { return SchemaNameRules.lookupKey(raw); }
    public static CheckElementTypeName rehydrate(String value, String key) { return new CheckElementTypeName(value, key); }
}
