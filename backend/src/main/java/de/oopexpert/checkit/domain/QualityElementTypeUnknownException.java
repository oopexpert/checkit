package de.oopexpert.checkit.domain;

import java.util.List;

/** Validation failure when the named quality-element type is not in this profile. */
public class QualityElementTypeUnknownException extends ValidationException {
    public QualityElementTypeUnknownException() {
        super(List.of(new FieldError("qualityElementType", "QUALITY_ELEMENT_TYPE_UNKNOWN")));
    }
}
