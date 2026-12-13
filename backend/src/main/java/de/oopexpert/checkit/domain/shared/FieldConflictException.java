package de.oopexpert.checkit.domain.shared;

import java.util.List;

public class FieldConflictException extends ValidationException {

    public FieldConflictException(String code, List<FieldError> fieldErrors) {
        super(fieldErrors, code);
    }
}
