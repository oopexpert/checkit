package de.oopexpert.checkit.domain;

import java.util.List;

public class CategoryTypeAlreadyExistsException extends FieldConflictException {
    public CategoryTypeAlreadyExistsException() {
        super("CATEGORY_TYPE_ALREADY_EXISTS", List.of(new FieldError("checkElementType", "CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED")));
    }
}
