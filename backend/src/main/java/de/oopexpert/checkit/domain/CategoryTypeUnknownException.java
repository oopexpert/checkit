package de.oopexpert.checkit.domain;

import java.util.List;

/** Validation failure when a named assignment is absent from the profile's schema. */
public class CategoryTypeUnknownException extends ValidationException {
    public CategoryTypeUnknownException() {
        super(List.of(new FieldError("checkElementType", "CATEGORY_TYPE_UNKNOWN")));
    }
}
