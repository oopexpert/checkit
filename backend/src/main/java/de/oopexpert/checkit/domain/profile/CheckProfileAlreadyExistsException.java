package de.oopexpert.checkit.domain.profile;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public class CheckProfileAlreadyExistsException extends FieldConflictException {
    public CheckProfileAlreadyExistsException() {
        super(ErrorCodes.PROFILE_ALREADY_EXISTS, List.of(new FieldError("name", ErrorCodes.NAME_TAKEN)));
    }
}
