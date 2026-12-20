package de.oopexpert.checkit.domain.profile;

import de.oopexpert.checkit.domain.shared.AlreadyExistsException;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public class QualityElementAlreadyExistsException extends AlreadyExistsException {
    public QualityElementAlreadyExistsException() { super(ErrorCodes.QUALITY_ELEMENT_ALREADY_EXISTS); }
}
