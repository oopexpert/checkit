package de.oopexpert.checkit.domain.identity;

import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import de.oopexpert.checkit.domain.shared.Validation;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public record Username(String value) {

    public static final int MIN_LENGTH = 3;
    public static final int MAX_LENGTH = 30;
    public static final String PATTERN = "[a-z0-9][a-z0-9._-]*";
    private static final Pattern VALID = Pattern.compile("[a-z0-9][a-z0-9._-]{2,29}");

    public Username {
        value = normalize(value);
        Validation validation = new Validation();
        validate(value, validation, "username");
        validation.throwIfInvalid();
    }

    public static String normalize(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }

    public static void validate(String value, Validation validation, String field) {
        if (value.isEmpty()) {
            validation.add(field, ErrorCodes.USERNAME_REQUIRED);
            return;
        }
        if (value.length() < MIN_LENGTH) {
            validation.add(field, ErrorCodes.USERNAME_TOO_SHORT, Map.of("min", MIN_LENGTH));
            return;
        }
        if (value.length() > MAX_LENGTH) {
            validation.add(field, ErrorCodes.USERNAME_TOO_LONG, Map.of("max", MAX_LENGTH));
            return;
        }
        if (!VALID.matcher(value).matches()) {
            validation.add(field, ErrorCodes.USERNAME_INVALID_CHARS);
            return;
        }
        if (value.equals("new")) {
            validation.add(field, ErrorCodes.USERNAME_RESERVED);
        }
    }
}
