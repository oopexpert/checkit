package de.oopexpert.checkit.domain.check;

import de.oopexpert.checkit.domain.shared.NotFoundException;

public class CheckItemNotFoundException extends NotFoundException {
    public CheckItemNotFoundException() { super("CHECK_ITEM_NOT_FOUND"); }
}
