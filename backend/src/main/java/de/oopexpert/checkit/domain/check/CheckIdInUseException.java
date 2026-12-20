package de.oopexpert.checkit.domain.check;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class CheckIdInUseException extends RuntimeException {
    public CheckIdInUseException() { super(ErrorCodes.CHECK_ID_IN_USE); }
}
