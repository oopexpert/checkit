package de.oopexpert.checkit.domain;

import java.util.List;

public class UnitUnderTestAlreadyExistsException extends FieldConflictException {
    public UnitUnderTestAlreadyExistsException() {
        super("UNIT_UNDER_TEST_ALREADY_EXISTS", List.of(new FieldError("name", "NAME_TAKEN")));
    }
}
