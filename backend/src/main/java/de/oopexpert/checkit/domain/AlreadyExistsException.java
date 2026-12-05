package de.oopexpert.checkit.domain;

public class AlreadyExistsException extends RuntimeException {
    public AlreadyExistsException(String code) { super(code); }
    public String code() { return getMessage(); }
}
