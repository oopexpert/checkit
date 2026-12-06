package de.oopexpert.checkit.domain;

public class UserSelectionUnavailableException extends RuntimeException {
    public UserSelectionUnavailableException() {
        super("USER_SELECTION_UNAVAILABLE");
    }
}
