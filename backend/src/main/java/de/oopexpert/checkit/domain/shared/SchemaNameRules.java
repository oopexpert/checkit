package de.oopexpert.checkit.domain.shared;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Shared normalization and validation for names used to address schema resources. */
public final class SchemaNameRules {
    private SchemaNameRules() { }

    public static String normalize(String raw) {
        return Normalizer.normalize(raw == null ? "" : raw.strip(), Normalizer.Form.NFC);
    }

    public static String lookupKey(String raw) {
        return normalize(raw).toLowerCase(Locale.ROOT);
    }

    public static String validate(String raw, List<String> reservedNames) {
        String normalized = normalize(raw);
        Validation validation = new Validation();
        if (raw != null && raw.codePoints().anyMatch(Character::isISOControl)) validation.add("name", ErrorCodes.NAME_INVALID);
        if (normalized.isEmpty() || normalized.codePoints().allMatch(SchemaNameRules::isWhitespace)) {
            validation.add("name", ErrorCodes.NAME_REQUIRED);
        }
        if (normalized.codePointCount(0, normalized.length()) > 100) {
            validation.add("name", ErrorCodes.NAME_TOO_LONG, Map.of("max", 100));
        }
        if (normalized.codePoints().anyMatch(SchemaNameRules::isForbidden)) validation.add("name", ErrorCodes.NAME_INVALID);
        String key = lookupKey(normalized);
        if (reservedNames.contains(key) || key.equals(".") || key.equals("..")) validation.add("name", ErrorCodes.NAME_RESERVED);
        validation.throwIfInvalid();
        return normalized;
    }

    private static boolean isWhitespace(int codePoint) {
        return Character.isWhitespace(codePoint) || Character.isSpaceChar(codePoint);
    }

    private static boolean isForbidden(int codePoint) {
        return codePoint == '/' || codePoint == '\\' || Character.isISOControl(codePoint);
    }
}
