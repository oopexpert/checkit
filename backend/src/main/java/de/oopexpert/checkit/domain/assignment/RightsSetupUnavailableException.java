package de.oopexpert.checkit.domain.assignment;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class RightsSetupUnavailableException extends RuntimeException {
    public RightsSetupUnavailableException(Throwable cause) { super(ErrorCodes.RIGHTS_SETUP_UNAVAILABLE, cause); }
}
