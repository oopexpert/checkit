package de.oopexpert.checkit.domain.check;

public class CheckNotCompletedException extends RuntimeException {
    public CheckNotCompletedException() { super("CHECK_NOT_COMPLETED"); }
}
