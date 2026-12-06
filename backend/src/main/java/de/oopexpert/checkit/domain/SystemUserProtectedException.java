package de.oopexpert.checkit.domain;

public class SystemUserProtectedException extends RuntimeException {
    public SystemUserProtectedException() { super("SYSTEM_USER_PROTECTED"); }
}
