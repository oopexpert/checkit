package de.oopexpert.checkit.domain;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public record ClientName(String value, String key) {
    private static final List<String> RESERVED_NAMES = List.of("new", "meine");

    public static ClientName from(String raw) {
        String normalized = normalize(raw);
        Validation validation = new Validation();
        if (raw != null && raw.codePoints().anyMatch(Character::isISOControl)) {
            validation.add("name", "NAME_INVALID");
        }
        if (normalized.isEmpty() || normalized.codePoints().allMatch(ClientName::isWhitespace)) {
            validation.add("name", "NAME_REQUIRED");
        }
        if (normalized.codePointCount(0, normalized.length()) > 100) {
            validation.add("name", "NAME_TOO_LONG", Map.of("max", 100));
        }
        if (normalized.codePoints().anyMatch(ClientName::isForbidden)) validation.add("name", "NAME_INVALID");
        String key = lookupKey(normalized);
        if (RESERVED_NAMES.contains(key) || key.equals(".") || key.equals("..")) validation.add("name", "NAME_RESERVED");
        validation.throwIfInvalid();
        return new ClientName(normalized, key);
    }

    /** Normalizes a path-segment lookup without applying form validation rules. */
    public static String lookupKey(String raw) {
        return normalize(raw).toLowerCase(Locale.ROOT);
    }

    private static String normalize(String raw) {
        return Normalizer.normalize(raw == null ? "" : raw.strip(), Normalizer.Form.NFC);
    }

    /** Reconstitutes a value already validated and persisted by the application. */
    public static ClientName rehydrate(String value, String key) {
        return new ClientName(value, key);
    }

    private static boolean isWhitespace(int codePoint) {
        return Character.isWhitespace(codePoint) || Character.isSpaceChar(codePoint);
    }

    private static boolean isForbidden(int codePoint) {
        return codePoint == '/' || codePoint == '\\' || Character.isISOControl(codePoint);
    }
}
