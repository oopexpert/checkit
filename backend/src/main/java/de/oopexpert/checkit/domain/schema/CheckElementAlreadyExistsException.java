package de.oopexpert.checkit.domain.schema;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public class CheckElementAlreadyExistsException extends FieldConflictException {
    public CheckElementAlreadyExistsException() {
        super(ErrorCodes.CHECK_ELEMENT_ALREADY_EXISTS, List.of(new FieldError("checkElementType", ErrorCodes.CHECK_ELEMENT_ALREADY_PRESENT)));
    }
}
