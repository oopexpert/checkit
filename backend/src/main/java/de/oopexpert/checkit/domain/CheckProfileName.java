package de.oopexpert.checkit.domain;

import java.util.List;

public record CheckProfileName(String value, String key) {
    private static final List<String> RESERVED_NAMES = List.of("new");

    public static CheckProfileName from(String raw) {
        String value = SchemaNameRules.validate(raw, RESERVED_NAMES);
        return new CheckProfileName(value, SchemaNameRules.lookupKey(value));
    }

    public static String lookupKey(String raw) {
        return SchemaNameRules.lookupKey(raw);
    }

    /** Reconstitutes a name already validated and persisted by the application. */
    public static CheckProfileName rehydrate(String value, String key) {
        return new CheckProfileName(value, key);
    }
}
