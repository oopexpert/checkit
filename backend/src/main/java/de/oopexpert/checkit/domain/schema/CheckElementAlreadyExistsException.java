package de.oopexpert.checkit.domain.schema;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;

public class CheckElementAlreadyExistsException extends FieldConflictException {
    public CheckElementAlreadyExistsException() {
        super("CHECK_ELEMENT_ALREADY_EXISTS", List.of(new FieldError("checkElementType", "CHECK_ELEMENT_ALREADY_PRESENT")));
    }
}
