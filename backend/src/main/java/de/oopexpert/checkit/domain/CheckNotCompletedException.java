package de.oopexpert.checkit.domain;

public class CheckNotCompletedException extends RuntimeException {
    public CheckNotCompletedException() { super("CHECK_NOT_COMPLETED"); }
}
