package de.oopexpert.checkit.domain.check;

public class CheckCompletedException extends RuntimeException {
    public CheckCompletedException() { super("CHECK_COMPLETED"); }
}
