package de.oopexpert.checkit.domain.client;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ValidationException;

public class ClientAlreadyExistsException extends ValidationException {
    public ClientAlreadyExistsException() {
        super(List.of(new FieldError("name", "NAME_TAKEN")), "CLIENT_ALREADY_EXISTS");
    }
}
