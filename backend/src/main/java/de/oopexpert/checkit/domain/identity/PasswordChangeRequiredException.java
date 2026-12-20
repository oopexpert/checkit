package de.oopexpert.checkit.domain.identity;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class PasswordChangeRequiredException extends RuntimeException {
    public PasswordChangeRequiredException() { super(ErrorCodes.PASSWORD_CHANGE_REQUIRED); }
    public String code() { return ErrorCodes.PASSWORD_CHANGE_REQUIRED; }
}
