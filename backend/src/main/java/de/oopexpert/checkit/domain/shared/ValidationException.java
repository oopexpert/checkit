package de.oopexpert.checkit.domain.shared;

import java.util.List;

public class ValidationException extends RuntimeException {

    private final List<FieldError> fieldErrors;
    private final String code;

    public ValidationException(List<FieldError> fieldErrors) {
        this(fieldErrors, ErrorCodes.VALIDATION_FAILED);
    }

    public ValidationException(List<FieldError> fieldErrors, String code) {
        super(code);
        this.fieldErrors = List.copyOf(fieldErrors);
        this.code = code;
    }

    public String code() {
        return code;
    }

    public List<FieldError> fieldErrors() {
        return fieldErrors;
    }
}
