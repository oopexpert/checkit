package de.oopexpert.checkit.domain.profile;

import de.oopexpert.checkit.domain.shared.AlreadyExistsException;

public class QualityElementAlreadyExistsException extends AlreadyExistsException {
    public QualityElementAlreadyExistsException() { super("QUALITY_ELEMENT_ALREADY_EXISTS"); }
}
