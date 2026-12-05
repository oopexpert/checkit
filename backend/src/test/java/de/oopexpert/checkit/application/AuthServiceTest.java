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
    @Test void logoutRevokesProvidedTokenAndLogsOutEvenWithoutToken() {
        RecordingAuthentication port = new RecordingAuthentication();
        AuthService service = new AuthService(port);

        service.logout("old-session-token");
        assertEquals("old-session-token", port.revokedToken);
        assertEquals(1, port.logoutCalls);

        service.logout((String) null);
        assertEquals(1, port.revokeCalls);
        assertEquals(2, port.logoutCalls);
    }
    private static class RecordingAuthentication extends AuthenticationPort {
        private int calls;
        private String username;
        private String revokedToken;
        private int revokeCalls;
        private int logoutCalls;
        public RecordingAuthentication() { }
        @Override public AuthenticatedUser login(String username, String password) { calls++; this.username = username; return new AuthenticatedUser(username, false, false); }
        @Override public boolean bind(String token) { return false; }
        @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser(username, false, false); }
        @Override public void logout() { logoutCalls++; }
        @Override public String issueToken() { return "test-session-token"; }
        @Override public String currentToken() { return null; }
        @Override public void revoke(String token) { revokeCalls++; revokedToken = token; }
    }
}
