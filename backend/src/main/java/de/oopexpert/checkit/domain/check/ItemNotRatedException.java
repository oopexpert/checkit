package de.oopexpert.checkit.domain.check;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class ItemNotRatedException extends RuntimeException {
    public ItemNotRatedException() { super(ErrorCodes.ITEM_NOT_RATED); }
}
