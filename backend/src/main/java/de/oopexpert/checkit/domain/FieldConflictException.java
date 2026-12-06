package de.oopexpert.checkit.domain;

import java.util.List;

public class FieldConflictException extends ValidationException {

    public FieldConflictException(String code, List<FieldError> fieldErrors) {
        super(fieldErrors, code);
    }
}
