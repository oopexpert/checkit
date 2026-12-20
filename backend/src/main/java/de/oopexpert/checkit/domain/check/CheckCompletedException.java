package de.oopexpert.checkit.domain.check;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class CheckCompletedException extends RuntimeException {
    public CheckCompletedException() { super(ErrorCodes.CHECK_COMPLETED); }
}
