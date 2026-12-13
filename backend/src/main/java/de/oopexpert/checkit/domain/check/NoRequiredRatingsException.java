package de.oopexpert.checkit.domain.check;

public class NoRequiredRatingsException extends RuntimeException {
    public NoRequiredRatingsException() { super("NO_REQUIRED_RATINGS"); }
}
