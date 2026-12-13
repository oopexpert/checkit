package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.identity.SessionToken;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "port")
public class AuthenticationPort {
    public static final String SYSTEM_ADMIN_USERNAME = "security_admin";

    public AuthenticationPort() {
    }

    public AuthenticatedUser login(String username, String password) {
        throw new UnsupportedOperationException();
    }

    public boolean bind(SessionToken token) {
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

    public SessionToken issueToken() {
        throw new UnsupportedOperationException();
    }

    public String usernameForCurrentSession() {
        throw new UnsupportedOperationException();
    }

    public void revoke(SessionToken token) {
        throw new UnsupportedOperationException();
    }
}
