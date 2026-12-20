package de.oopexpert.checkit.domain.schema;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public class CategoryAlreadyExistsException extends FieldConflictException {
    public CategoryAlreadyExistsException() {
        super(ErrorCodes.CATEGORY_ALREADY_EXISTS, List.of(new FieldError("name", ErrorCodes.NAME_TAKEN)));
    }
}
