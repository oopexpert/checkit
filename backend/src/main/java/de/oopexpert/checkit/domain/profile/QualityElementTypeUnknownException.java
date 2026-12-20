package de.oopexpert.checkit.domain.profile;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

/** Validation failure when the named quality-element type is not in this profile. */
public class QualityElementTypeUnknownException extends ValidationException {
    public QualityElementTypeUnknownException() {
        super(List.of(new FieldError("qualityElementType", ErrorCodes.QUALITY_ELEMENT_TYPE_UNKNOWN)));
    }
}
