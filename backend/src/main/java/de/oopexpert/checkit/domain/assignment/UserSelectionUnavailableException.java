package de.oopexpert.checkit.domain.assignment;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class UserSelectionUnavailableException extends RuntimeException {
    public UserSelectionUnavailableException() {
        super(ErrorCodes.USER_SELECTION_UNAVAILABLE);
    }
}
