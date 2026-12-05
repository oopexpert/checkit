package de.oopexpert.checkit.domain;

public class AccessDeniedException extends RuntimeException {
    public AccessDeniedException() { super("FORBIDDEN"); }
    public String code() { return "FORBIDDEN"; }
}
