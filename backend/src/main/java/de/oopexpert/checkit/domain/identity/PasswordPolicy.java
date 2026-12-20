package de.oopexpert.checkit.domain.identity;

import java.util.Map;
import de.oopexpert.checkit.domain.shared.Validation;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public class PasswordPolicy {

    public static final int MIN_LENGTH = 8;
    public static final int MAX_LENGTH = 128;

    public void validate(String value, String field, Validation validation) {
        if (value == null || value.isBlank()) {
            validation.add(field, ErrorCodes.PASSWORD_REQUIRED);
            return;
        }
        if (value.length() < MIN_LENGTH) {
            validation.add(field, ErrorCodes.PASSWORD_TOO_SHORT, Map.of("min", MIN_LENGTH));
            return;
        }
        if (value.length() > MAX_LENGTH) {
            validation.add(field, ErrorCodes.PASSWORD_TOO_LONG, Map.of("max", MAX_LENGTH));
        }
    }
}
