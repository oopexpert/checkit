package de.oopexpert.checkit.domain.profile;

import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public class QualityElementNotFoundException extends NotFoundException {
    public QualityElementNotFoundException() { super(ErrorCodes.QUALITY_ELEMENT_NOT_FOUND); }
}
