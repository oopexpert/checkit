package de.oopexpert.checkit.domain.schema;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public class CategoryTypeAlreadyExistsException extends FieldConflictException {
    public CategoryTypeAlreadyExistsException() {
        super(ErrorCodes.CATEGORY_TYPE_ALREADY_EXISTS, List.of(new FieldError("checkElementType", ErrorCodes.CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED)));
    }
}
