package de.oopexpert.checkit.domain;

import java.util.List;

public record CategoryName(String value, String key) {
    private static final List<String> RESERVED_NAMES = List.of("new");

    public static CategoryName from(String raw) {
        String value = SchemaNameRules.validate(raw, RESERVED_NAMES);
        return new CategoryName(value, SchemaNameRules.lookupKey(value));
    }

    public static String lookupKey(String raw) {
        return SchemaNameRules.lookupKey(raw);
    }

    /** Reconstitutes a name already validated and persisted by the application. */
    public static CategoryName rehydrate(String value, String key) {
        return new CategoryName(value, key);
    }
}
