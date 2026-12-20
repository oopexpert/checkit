package de.oopexpert.checkit.domain.identity;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class AccessDeniedException extends RuntimeException {
    public AccessDeniedException() { super(ErrorCodes.FORBIDDEN); }
    public String code() { return ErrorCodes.FORBIDDEN; }
}
