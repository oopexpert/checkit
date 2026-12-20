package de.oopexpert.checkit.domain.client;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public class ClientAlreadyExistsException extends ValidationException {
    public ClientAlreadyExistsException() {
        super(List.of(new FieldError("name", ErrorCodes.NAME_TAKEN)), ErrorCodes.CLIENT_ALREADY_EXISTS);
    }
}
