package de.oopexpert.checkit.domain;

public class CheckCompletedException extends RuntimeException {
    public CheckCompletedException() { super("CHECK_COMPLETED"); }
}
