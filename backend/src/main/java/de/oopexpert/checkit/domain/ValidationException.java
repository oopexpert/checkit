package de.oopexpert.checkit.domain;

import java.util.List;

public class ValidationException extends RuntimeException {

    private final List<FieldError> fieldErrors;

    public ValidationException(List<FieldError> fieldErrors) {
        super("VALIDATION_FAILED");
        this.fieldErrors = List.copyOf(fieldErrors);
    }

    public String code() {
        return "VALIDATION_FAILED";
    }

    public List<FieldError> fieldErrors() {
        return fieldErrors;
    }
}
