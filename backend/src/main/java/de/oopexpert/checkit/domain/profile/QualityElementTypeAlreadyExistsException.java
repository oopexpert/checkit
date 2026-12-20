package de.oopexpert.checkit.domain.profile;

import java.util.List;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public class QualityElementTypeAlreadyExistsException extends FieldConflictException {
    public QualityElementTypeAlreadyExistsException() {
        super(ErrorCodes.QUALITY_ELEMENT_TYPE_ALREADY_EXISTS, List.of(new FieldError("name", ErrorCodes.NAME_TAKEN)));
    }
}
