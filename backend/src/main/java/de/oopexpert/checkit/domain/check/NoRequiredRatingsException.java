package de.oopexpert.checkit.domain.check;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class NoRequiredRatingsException extends RuntimeException {
    public NoRequiredRatingsException() { super(ErrorCodes.NO_REQUIRED_RATINGS); }
}
