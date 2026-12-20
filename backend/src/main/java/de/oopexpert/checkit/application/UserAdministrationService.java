package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.UserAdministrationPort;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.shared.AlreadyExistsException;
import de.oopexpert.checkit.domain.identity.PasswordPolicy;
import de.oopexpert.checkit.domain.identity.OwnAccountProtectedException;
import de.oopexpert.checkit.domain.identity.User;
import de.oopexpert.checkit.domain.identity.Username;
import de.oopexpert.checkit.domain.shared.Validation;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.Comparator;
import java.util.List;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class UserAdministrationService {
    private final UserAdministrationPort users;
    private final AuthenticationPort authentication;

    public UserAdministrationService(UserAdministrationPort users, AuthenticationPort authentication) {
        this.users = users;
        this.authentication = authentication;
    }

    public List<UserView> list() {
        requireUserManager();
        String current = authentication.currentUser().username();
        return users.list().stream().sorted(Comparator.comparing(User::username, String.CASE_INSENSITIVE_ORDER))
                .map(user -> new UserView(user.username(), user.passwordChangeRequired(), user.username().equals(current))).toList();
    }

    public void requireUserManager() {
        var current = authentication.currentUser();
        if (current.passwordChangeRequired()) users.list();
        if (!current.canManageUsers()) throw new AccessDeniedException();
    }

    public UserView find(String username) {
        requireUserManager();
        return users.find(Username.normalize(username)).map(user -> view(user, authentication.currentUser().username()))
                .orElseThrow(() -> new de.oopexpert.checkit.domain.shared.NotFoundException(ErrorCodes.USER_NOT_FOUND));
    }

    public void resetPassword(String rawUsername, String newInitialPassword) {
        requireUserManager();
        String username = Username.normalize(rawUsername);
        if (username.equals(authentication.currentUser().username())) throw new OwnAccountProtectedException();
        users.find(username).orElseThrow(() -> new de.oopexpert.checkit.domain.shared.NotFoundException(ErrorCodes.USER_NOT_FOUND));
        Validation validation = new Validation();
        new PasswordPolicy().validate(newInitialPassword, "newInitialPassword", validation);
        validation.throwIfInvalid();
        users.resetPassword(username, newInitialPassword);
    }

    public void delete(String rawUsername) {
        requireUserManager();
        String username = Username.normalize(rawUsername);
        if (username.equals(Username.normalize(authentication.currentUser().username()))) throw new OwnAccountProtectedException();
        users.find(username).orElseThrow(() -> new de.oopexpert.checkit.domain.shared.NotFoundException(ErrorCodes.USER_NOT_FOUND));
        users.delete(username);
    }

    public UserView create(String rawUsername, String initialPassword) {
        requireUserManager();
        String username = Username.normalize(rawUsername);
        Validation validation = new Validation();
        Username.validate(username, validation, "username");
        new PasswordPolicy().validate(initialPassword, "initialPassword", validation);
        validation.throwIfInvalid();
        User created;
        try { created = users.create(username, initialPassword); }
        catch (AlreadyExistsException exists) {
            throw new de.oopexpert.checkit.domain.shared.ValidationException(
                    List.of(new de.oopexpert.checkit.domain.shared.FieldError("username", ErrorCodes.USERNAME_TAKEN)), ErrorCodes.USER_ALREADY_EXISTS);
        }
        try {
            users.requirePasswordChange(username, initialPassword);
        } catch (RuntimeException failure) {
            try { users.delete(username); }
            catch (RuntimeException compensationFailure) { failure.addSuppressed(compensationFailure); }
            throw failure;
        }
        return new UserView(created.username(), true, false);
    }

    private UserView view(User user, String current) {
        return new UserView(user.username(), user.passwordChangeRequired(), user.username().equals(current));
    }

    public record UserView(String username, boolean passwordChangeRequired, boolean self) { }
}
