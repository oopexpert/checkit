package de.oopexpert.checkit.domain.identity;

public class NotAuthenticatedException extends RuntimeException {
    public NotAuthenticatedException(String code) { super(code); }
    public String code() { return getMessage(); }
}
