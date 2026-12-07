package de.oopexpert.checkit.domain;

import java.util.List;

public class CategoryAlreadyExistsException extends FieldConflictException {
    public CategoryAlreadyExistsException() {
        super("CATEGORY_ALREADY_EXISTS", List.of(new FieldError("name", "NAME_TAKEN")));
    }
}
