package de.oopexpert.checkit.domain;

import java.util.List;

public class CheckElementTypeAlreadyExistsException extends FieldConflictException {
    public CheckElementTypeAlreadyExistsException() {
        super("CHECK_ELEMENT_TYPE_ALREADY_EXISTS", List.of(new FieldError("name", "NAME_TAKEN")));
    }
}
