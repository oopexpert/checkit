package de.oopexpert.checkit.domain.release;

public class ProfileNotReleasedException extends RuntimeException {
    public ProfileNotReleasedException() { super("PROFILE_NOT_RELEASED"); }
}
