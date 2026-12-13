package de.oopexpert.checkit.domain.client;

import java.util.List;
import de.oopexpert.checkit.domain.shared.SchemaNameRules;

public record ClientName(String value, String key) {
    private static final List<String> RESERVED_NAMES = List.of("new", "meine");

    public static ClientName from(String raw) {
        String normalized = SchemaNameRules.validate(raw, RESERVED_NAMES);
        String key = lookupKey(normalized);
        return new ClientName(normalized, key);
    }

    /** Normalizes a path-segment lookup without applying form validation rules. */
    public static String lookupKey(String raw) {
        return SchemaNameRules.lookupKey(raw);
    }

    /** Reconstitutes a value already validated and persisted by the application. */
    public static ClientName rehydrate(String value, String key) {
        return new ClientName(value, key);
    }

}
