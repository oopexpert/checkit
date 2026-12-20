package de.oopexpert.checkit.domain.release;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class ProfileNotReleasedException extends RuntimeException {
    public ProfileNotReleasedException() { super(ErrorCodes.PROFILE_NOT_RELEASED); }
}
