package de.oopexpert.checkit.domain.identity;

public class SystemUserProtectedException extends RuntimeException {
    public SystemUserProtectedException() { super("SYSTEM_USER_PROTECTED"); }
}
