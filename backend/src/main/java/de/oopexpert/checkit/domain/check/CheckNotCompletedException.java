package de.oopexpert.checkit.domain.check;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class CheckNotCompletedException extends RuntimeException {
    public CheckNotCompletedException() { super(ErrorCodes.CHECK_NOT_COMPLETED); }
}
