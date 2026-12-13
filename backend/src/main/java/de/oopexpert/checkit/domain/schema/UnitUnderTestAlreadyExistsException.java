package de.oopexpert.checkit.domain.schema;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;

public class UnitUnderTestAlreadyExistsException extends FieldConflictException {
    public UnitUnderTestAlreadyExistsException() {
        super("UNIT_UNDER_TEST_ALREADY_EXISTS", List.of(new FieldError("name", "NAME_TAKEN")));
    }
}
