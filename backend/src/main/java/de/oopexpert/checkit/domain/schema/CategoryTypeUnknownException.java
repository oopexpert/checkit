package de.oopexpert.checkit.domain.schema;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

/** Validation failure when a named assignment is absent from the profile's schema. */
public class CategoryTypeUnknownException extends ValidationException {
    public CategoryTypeUnknownException() {
        super(List.of(new FieldError("checkElementType", ErrorCodes.CATEGORY_TYPE_UNKNOWN)));
    }
}
