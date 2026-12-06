package de.oopexpert.checkit.domain;

public class RightsSetupUnavailableException extends RuntimeException {
    public RightsSetupUnavailableException(Throwable cause) { super("RIGHTS_SETUP_UNAVAILABLE", cause); }
}
