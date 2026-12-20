package de.oopexpert.checkit.domain.identity;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class LastAdministratorException extends RuntimeException {
    public LastAdministratorException() { super(ErrorCodes.LAST_ADMINISTRATOR); }
}
