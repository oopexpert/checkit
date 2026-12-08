package de.oopexpert.checkit.domain;

import java.util.List;

public class CheckElementAlreadyExistsException extends FieldConflictException {
    public CheckElementAlreadyExistsException() {
        super("CHECK_ELEMENT_ALREADY_EXISTS", List.of(new FieldError("checkElementType", "CHECK_ELEMENT_ALREADY_PRESENT")));
    }
}
