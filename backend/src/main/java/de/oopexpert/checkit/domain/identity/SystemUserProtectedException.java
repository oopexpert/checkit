package de.oopexpert.checkit.domain.identity;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class SystemUserProtectedException extends RuntimeException {
    public SystemUserProtectedException() { super(ErrorCodes.SYSTEM_USER_PROTECTED); }
}
