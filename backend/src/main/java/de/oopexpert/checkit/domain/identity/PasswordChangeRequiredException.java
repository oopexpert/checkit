package de.oopexpert.checkit.domain.identity;

public class PasswordChangeRequiredException extends RuntimeException {
    public PasswordChangeRequiredException() { super("PASSWORD_CHANGE_REQUIRED"); }
    public String code() { return "PASSWORD_CHANGE_REQUIRED"; }
}
