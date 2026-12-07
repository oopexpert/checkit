package de.oopexpert.checkit.domain;

import java.util.List;

public record UnitUnderTestName(String value, String key) {
    public static UnitUnderTestName from(String raw) {
        String value = SchemaNameRules.validate(raw, List.of("new"));
        return new UnitUnderTestName(value, SchemaNameRules.lookupKey(value));
    }
    public static String lookupKey(String raw) { return SchemaNameRules.lookupKey(raw); }
    public static UnitUnderTestName rehydrate(String value, String key) { return new UnitUnderTestName(value, key); }
}
