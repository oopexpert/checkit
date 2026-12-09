package de.oopexpert.checkit.domain;

import java.util.List;

public class QualityElementTypeAlreadyExistsException extends FieldConflictException {
    public QualityElementTypeAlreadyExistsException() {
        super("QUALITY_ELEMENT_TYPE_ALREADY_EXISTS", List.of(new FieldError("name", "NAME_TAKEN")));
    }
}
