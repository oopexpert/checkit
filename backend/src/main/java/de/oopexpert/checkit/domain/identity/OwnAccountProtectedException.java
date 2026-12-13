package de.oopexpert.checkit.domain.identity;

public class OwnAccountProtectedException extends RuntimeException {
    public OwnAccountProtectedException() { super("OWN_ACCOUNT_PROTECTED"); }
}
