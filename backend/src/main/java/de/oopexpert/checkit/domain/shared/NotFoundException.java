package de.oopexpert.checkit.domain.shared;

public class NotFoundException extends RuntimeException {
    public NotFoundException(String code) { super(code); }
    public String code() { return getMessage(); }
}
