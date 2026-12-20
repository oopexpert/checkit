package de.oopexpert.checkit.domain.check;

import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

public class CheckItemNotFoundException extends NotFoundException {
    public CheckItemNotFoundException() { super(ErrorCodes.CHECK_ITEM_NOT_FOUND); }
}
