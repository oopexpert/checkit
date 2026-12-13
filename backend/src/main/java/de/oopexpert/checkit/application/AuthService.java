package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.identity.AuthenticationFailedException;
import de.oopexpert.checkit.domain.identity.PasswordPolicy;
import de.oopexpert.checkit.domain.identity.SessionToken;
import de.oopexpert.checkit.domain.identity.Username;
import de.oopexpert.checkit.domain.shared.Validation;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable
public class AuthService {

    private final AuthenticationPort authentication;
    public AuthService(AuthenticationPort authentication) {
        this.authentication = authentication;
    }

    public AuthenticatedUser login(String username, String password) {
        Validation validation = new Validation();
        if (username == null || username.isBlank()) validation.add("username", "USERNAME_REQUIRED");
        if (password == null || password.isBlank()) validation.add("password", "PASSWORD_REQUIRED");
        validation.throwIfInvalid();
        if (username.length() > 128 || password.length() > 1024) throw new AuthenticationFailedException();
        String normalized = Username.normalize(username);
        return authentication.login(normalized, password);
    }

    public boolean bind(SessionToken token) {
        return authentication.bind(token);
    }

    public AuthenticatedUser currentUser() {
        return authentication.currentUser();
    }

    public void changePassword(String currentPassword, String newPassword) {
        Validation validation = new Validation();
        if (currentPassword == null || currentPassword.isBlank()) {
            validation.add("currentPassword", "CURRENT_PASSWORD_REQUIRED");
        }
        new PasswordPolicy().validate(newPassword, "newPassword", validation);
        if (currentPassword != null && newPassword != null && newPassword.equals(currentPassword)) {
            validation.add("newPassword", "PASSWORD_UNCHANGED");
        }
        validation.throwIfInvalid();
        authentication.changePassword(currentPassword, newPassword);
    }

    public void logout() {
        authentication.logout();
    }

    public void logout(SessionToken token) {
        if (token != null) authentication.revoke(token);
        authentication.logout();
    }

    public void unbind() { authentication.unbind(); }

    public SessionToken issueToken() {
        return authentication.issueToken();
    }

    public String usernameForCurrentSession() {
        return authentication.usernameForCurrentSession();
    }

    public void revoke(SessionToken token) {
        if (token == null) return;
        authentication.revoke(token);
    }
}
