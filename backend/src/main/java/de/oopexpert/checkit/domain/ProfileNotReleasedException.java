package de.oopexpert.checkit.domain;

public class ProfileNotReleasedException extends RuntimeException {
    public ProfileNotReleasedException() { super("PROFILE_NOT_RELEASED"); }
}
