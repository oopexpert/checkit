package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.identity.SessionToken;
import de.oopexpert.checkit.domain.shared.ValidationException;
import org.junit.jupiter.api.Test;

class AuthServiceTest {
    @Test void validatesRequiredFieldsBeforeCallingAuthenticationAndNormalizesUsername() {
        RecordingAuthentication port = new RecordingAuthentication();
        AuthService service = new AuthService(port, noOpAccess());
        assertThrows(ValidationException.class, () -> service.login(" ", " "));
        assertEquals(0, port.calls);
        service.login(" Anna ", "Dummy-Password-1");
        assertEquals("anna", port.username);
    }
    @Test void logoutRevokesProvidedTokenAndLogsOutEvenWithoutToken() {
        RecordingAuthentication port = new RecordingAuthentication();
        AuthService service = new AuthService(port, noOpAccess());

        SessionToken token = new SessionToken("old-session-token");
        service.logout(token);
        assertEquals("old-session-token", port.revokedToken);
        assertEquals(1, port.logoutCalls);

        service.logout((SessionToken) null);
        assertEquals(1, port.revokeCalls);
        assertEquals(2, port.logoutCalls);
    }

    @Test void revokeIgnoresMissingToken() {
        RecordingAuthentication port = new RecordingAuthentication();

        new AuthService(port, noOpAccess()).revoke(null);

        assertEquals(0, port.revokeCalls);
    }

    @Test void collectsPasswordErrorsBeforeCallingAuthentication() {
        RecordingAuthentication port = new RecordingAuthentication();
        AuthService service = new AuthService(port, noOpAccess());

        ValidationException failure = assertThrows(ValidationException.class, () -> service.changePassword(" ", "short"));

        assertEquals(java.util.List.of("currentPassword:CURRENT_PASSWORD_REQUIRED", "newPassword:PASSWORD_TOO_SHORT"),
                failure.fieldErrors().stream().map(error -> error.field() + ":" + error.code()).toList());
        assertEquals(java.util.Map.of("min", 8), failure.fieldErrors().get(1).params());
        assertEquals(0, port.passwordChangeCalls);
    }

    @Test void validatesRequiredLengthAndUnchangedPasswordInOrder() {
        RecordingAuthentication port = new RecordingAuthentication();
        AuthService service = new AuthService(port, noOpAccess());

        ValidationException missing = assertThrows(ValidationException.class, () -> service.changePassword(null, null));
        assertEquals(java.util.List.of("CURRENT_PASSWORD_REQUIRED", "PASSWORD_REQUIRED"),
                missing.fieldErrors().stream().map(error -> error.code()).toList());

        ValidationException unchanged = assertThrows(ValidationException.class,
                () -> service.changePassword("Valid-Password-1", "Valid-Password-1"));
        assertEquals("PASSWORD_UNCHANGED", unchanged.fieldErrors().getFirst().code());

        ValidationException tooLong = assertThrows(ValidationException.class,
                () -> service.changePassword("old", "x".repeat(129)));
        assertEquals("PASSWORD_TOO_LONG", tooLong.fieldErrors().getFirst().code());
        assertEquals(java.util.Map.of("max", 128), tooLong.fieldErrors().getFirst().params());
        assertEquals(0, port.passwordChangeCalls);
    }

    @Test void delegatesValidPasswordChange() {
        RecordingAuthentication port = new RecordingAuthentication();
        new AuthService(port, noOpAccess()).changePassword("old-password", "new-password");
        assertEquals(1, port.passwordChangeCalls);
        assertEquals("old-password", port.currentPassword);
        assertEquals("new-password", port.newPassword);
    }

    @Test
    void administratorLoginAndPasswordChangeTriggerBootstrapButFailuresDoNotChangeAuthenticationResult() {
        RecordingAuthentication authentication = new RecordingAuthentication();
        RecordingClientAccess access = new RecordingClientAccess();
        AuthService service = new AuthService(authentication, access);

        authentication.loginUser = new AuthenticatedUser("security_admin", false, true, true);
        AuthenticatedUser login = service.login("security_admin", "Valid-Password-1");
        assertEquals(authentication.loginUser, login);
        assertEquals(1, access.calls);

        access.calls = 0;
        authentication.loginUser = new AuthenticatedUser("anna", false, false, false);
        service.login("anna", "Valid-Password-1");
        assertEquals(0, access.calls);

        access.calls = 0;
        authentication.loginUser = new AuthenticatedUser("security_admin", true, false, false);
        service.login("security_admin", "Valid-Password-1");
        assertEquals(0, access.calls);

        authentication.currentUser = new AuthenticatedUser("anna", false, false, false);
        service.changePassword("old-password", "new-password");
        assertEquals(0, access.calls, "Passwortwechsel eines Nicht-Administrators startet keinen Bootstrap");

        authentication.loginUser = new AuthenticatedUser("security_admin", false, true, true);
        authentication.currentUser = authentication.loginUser;
        access.failure = new IllegalStateException("private failure detail");
        AuthenticatedUser successfulLogin = service.login("security_admin", "Valid-Password-1");
        assertEquals(authentication.loginUser, successfulLogin);

        access.calls = 0;
        service.changePassword("old-password", "new-password");
        assertEquals(1, access.calls);
        assertEquals(2, authentication.passwordChangeCalls,
                "erfolgreicher Passwortwechsel löst den Administrator-Bootstrap aus, ohne den Erfolg zu verändern");

        authentication.currentUserFailure = new IllegalStateException("current user unavailable");
        service.changePassword("old-password", "new-password");
        assertEquals(3, authentication.passwordChangeCalls,
                "Fehler beim Laden des Benutzers meldet den bereits erfolgreichen Passwortwechsel nicht als fehlgeschlagen");
    }

    private static ClientAccessPort noOpAccess() { return new ClientAccessPort() {
        @Override public void ensureAuthorities() { }
    }; }

    private static class RecordingClientAccess extends ClientAccessPort {
        private int calls;
        private RuntimeException failure;
        public RecordingClientAccess() { }
        @Override public void ensureAuthorities() { calls++; if (failure != null) throw failure; }
    }

    private static class RecordingAuthentication extends AuthenticationPort {
        private int calls;
        private String username;
        private String revokedToken;
        private int revokeCalls;
        private int logoutCalls;
        private int passwordChangeCalls;
        private String currentPassword;
        private String newPassword;
        private AuthenticatedUser loginUser = new AuthenticatedUser("anna", false, false, false);
        private AuthenticatedUser currentUser = loginUser;
        private RuntimeException currentUserFailure;
        public RecordingAuthentication() { }
        @Override public AuthenticatedUser login(String username, String password) {
            calls++;
            this.username = username;
            currentUser = loginUser;
            return loginUser;
        }
        @Override public boolean bind(SessionToken token) { return false; }
        @Override public AuthenticatedUser currentUser() {
            if (currentUserFailure != null) throw currentUserFailure;
            return currentUser;
        }
        @Override public void changePassword(String currentPassword, String newPassword) {
            passwordChangeCalls++;
            this.currentPassword = currentPassword;
            this.newPassword = newPassword;
        }
        @Override public void logout() { logoutCalls++; }
        @Override public SessionToken issueToken() { return new SessionToken("test-session-token"); }
        @Override public void revoke(SessionToken token) { revokeCalls++; revokedToken = token.value(); }
    }
}
