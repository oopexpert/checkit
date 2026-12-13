package de.oopexpert.checkit.domain.profile;

import de.oopexpert.checkit.domain.shared.NotFoundException;

public class QualityElementNotFoundException extends NotFoundException {
    public QualityElementNotFoundException() { super("QUALITY_ELEMENT_NOT_FOUND"); }
}
