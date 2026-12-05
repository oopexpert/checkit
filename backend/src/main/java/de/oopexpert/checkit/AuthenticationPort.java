package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "port")
public class AuthenticationPort {

    public AuthenticationPort() {
    }

    public AuthenticatedUser login(String username, String password) {
        throw new UnsupportedOperationException();
    }

    public boolean bind(String token) {
        throw new UnsupportedOperationException();
    }

    public AuthenticatedUser currentUser() {
        throw new UnsupportedOperationException();
    }

    public void changePassword(String currentPassword, String newPassword) {
        throw new UnsupportedOperationException();
    }

    public void logout() {
        throw new UnsupportedOperationException();
    }

    public void unbind() { throw new UnsupportedOperationException(); }

    public String issueToken() {
        throw new UnsupportedOperationException();
    }

    public String currentToken() {
        throw new UnsupportedOperationException();
    }

    public String usernameForCurrentSession() {
        throw new UnsupportedOperationException();
    }

    public void revoke(String token) {
        throw new UnsupportedOperationException();
    }
}
