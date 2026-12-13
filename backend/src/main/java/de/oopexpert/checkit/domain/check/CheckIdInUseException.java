package de.oopexpert.checkit.domain.check;

public class CheckIdInUseException extends RuntimeException {
    public CheckIdInUseException() { super("CHECK_ID_IN_USE"); }
}
