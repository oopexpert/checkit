package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.checkit.domain.ValidationException;
import org.junit.jupiter.api.Test;

class AuthServiceTest {
    @Test void validatesRequiredFieldsBeforeCallingAuthenticationAndNormalizesUsername() {
        RecordingAuthentication port = new RecordingAuthentication();
        AuthService service = new AuthService(port);
        assertThrows(ValidationException.class, () -> service.login(" ", " "));
        assertEquals(0, port.calls);
        service.login(" Anna ", "Dummy-Password-1");
        assertEquals("anna", port.username);
    }
    private static class RecordingAuthentication extends AuthenticationPort {
        private int calls;
        private String username;
        public RecordingAuthentication() { }
        @Override public AuthenticatedUser login(String username, String password) { calls++; this.username = username; return new AuthenticatedUser(username, false, false); }
        @Override public boolean bind(String token) { return false; }
        @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser(username, false, false); }
        @Override public void logout() { }
        @Override public String issueToken() { return "test-session-token"; }
        @Override public String currentToken() { return null; }
        @Override public void revoke(String token) { }
    }
}
