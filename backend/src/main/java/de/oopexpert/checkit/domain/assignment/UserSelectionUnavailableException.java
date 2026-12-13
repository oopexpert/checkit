package de.oopexpert.checkit.domain.assignment;

public class UserSelectionUnavailableException extends RuntimeException {
    public UserSelectionUnavailableException() {
        super("USER_SELECTION_UNAVAILABLE");
    }
}
