package de.oopexpert.checkit.domain.schema;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public class CheckElementTypeAlreadyExistsException extends FieldConflictException {
    public CheckElementTypeAlreadyExistsException() {
        super(ErrorCodes.CHECK_ELEMENT_TYPE_ALREADY_EXISTS, List.of(new FieldError("name", ErrorCodes.NAME_TAKEN)));
    }
}
