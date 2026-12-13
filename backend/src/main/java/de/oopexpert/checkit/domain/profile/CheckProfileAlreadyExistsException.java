package de.oopexpert.checkit.domain.profile;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;

public class CheckProfileAlreadyExistsException extends FieldConflictException {
    public CheckProfileAlreadyExistsException() {
        super("PROFILE_ALREADY_EXISTS", List.of(new FieldError("name", "NAME_TAKEN")));
    }
}
