package de.oopexpert.checkit.domain.schema;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;

public class CategoryTypeAlreadyExistsException extends FieldConflictException {
    public CategoryTypeAlreadyExistsException() {
        super("CATEGORY_TYPE_ALREADY_EXISTS", List.of(new FieldError("checkElementType", "CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED")));
    }
}
