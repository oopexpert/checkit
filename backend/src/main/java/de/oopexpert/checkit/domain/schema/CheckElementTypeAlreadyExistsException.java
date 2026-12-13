package de.oopexpert.checkit.domain.schema;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;

public class CheckElementTypeAlreadyExistsException extends FieldConflictException {
    public CheckElementTypeAlreadyExistsException() {
        super("CHECK_ELEMENT_TYPE_ALREADY_EXISTS", List.of(new FieldError("name", "NAME_TAKEN")));
    }
}
