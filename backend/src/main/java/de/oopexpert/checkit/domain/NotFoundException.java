package de.oopexpert.checkit.domain;

public class NotFoundException extends RuntimeException {
    public NotFoundException(String code) { super(code); }
    public String code() { return getMessage(); }
}
