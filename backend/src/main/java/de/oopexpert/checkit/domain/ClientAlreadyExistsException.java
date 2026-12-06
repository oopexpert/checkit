package de.oopexpert.checkit.domain;

import java.util.List;

public class ClientAlreadyExistsException extends ValidationException {
    public ClientAlreadyExistsException() {
        super(List.of(new FieldError("name", "NAME_TAKEN")), "CLIENT_ALREADY_EXISTS");
    }
}
