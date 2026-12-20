package de.oopexpert.checkit.domain.identity;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class OwnAccountProtectedException extends RuntimeException {
    public OwnAccountProtectedException() { super(ErrorCodes.OWN_ACCOUNT_PROTECTED); }
}
