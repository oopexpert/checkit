package de.oopexpert.checkit.domain;

import java.util.List;

public class CheckProfileAlreadyExistsException extends FieldConflictException {
    public CheckProfileAlreadyExistsException() {
        super("PROFILE_ALREADY_EXISTS", List.of(new FieldError("name", "NAME_TAKEN")));
    }
}
