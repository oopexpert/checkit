package de.oopexpert.checkit.domain;

public class AuthenticationFailedException extends RuntimeException {
    public AuthenticationFailedException() { super("LOGIN_FAILED"); }
    public String code() { return "LOGIN_FAILED"; }
}
