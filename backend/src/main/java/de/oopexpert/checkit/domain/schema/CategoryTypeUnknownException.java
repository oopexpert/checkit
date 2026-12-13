package de.oopexpert.checkit.domain.schema;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ValidationException;

/** Validation failure when a named assignment is absent from the profile's schema. */
public class CategoryTypeUnknownException extends ValidationException {
    public CategoryTypeUnknownException() {
        super(List.of(new FieldError("checkElementType", "CATEGORY_TYPE_UNKNOWN")));
    }
}
