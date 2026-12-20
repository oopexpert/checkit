package de.oopexpert.checkit.domain.identity;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class AuthenticationFailedException extends RuntimeException {
    public AuthenticationFailedException() { super(ErrorCodes.LOGIN_FAILED); }
    public String code() { return ErrorCodes.LOGIN_FAILED; }
}
