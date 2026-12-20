package de.oopexpert.checkit.domain.schema;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public class UnitUnderTestAlreadyExistsException extends FieldConflictException {
    public UnitUnderTestAlreadyExistsException() {
        super(ErrorCodes.UNIT_UNDER_TEST_ALREADY_EXISTS, List.of(new FieldError("name", ErrorCodes.NAME_TAKEN)));
    }
}
