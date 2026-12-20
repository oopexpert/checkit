package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.identity.AuthenticationFailedException;
import de.oopexpert.checkit.domain.identity.PasswordPolicy;
import de.oopexpert.checkit.domain.identity.SessionToken;
import de.oopexpert.checkit.domain.identity.Username;
import de.oopexpert.checkit.domain.shared.Validation;
import de.oopexpert.oopdi.annotation.Injectable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class AuthService {

    private static final Logger LOG = LoggerFactory.getLogger(AuthService.class);

    private final AuthenticationPort authentication;
    private final ClientAccessPort access;

    public AuthService(AuthenticationPort authentication, ClientAccessPort access) {
        this.authentication = authentication;
        this.access = access;
    }

    public AuthenticatedUser login(String username, String password) {
        Validation validation = new Validation();
        if (username == null || username.isBlank()) validation.add("username", ErrorCodes.USERNAME_REQUIRED);
        if (password == null || password.isBlank()) validation.add("password", ErrorCodes.PASSWORD_REQUIRED);
        validation.throwIfInvalid();
        if (username.length() > 128 || password.length() > 1024) throw new AuthenticationFailedException();
        String normalized = Username.normalize(username);
        AuthenticatedUser user = authentication.login(normalized, password);
        ensureAdministratorAuthorities(user);
        return user;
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
            validation.add("currentPassword", ErrorCodes.CURRENT_PASSWORD_REQUIRED);
        }
        new PasswordPolicy().validate(newPassword, "newPassword", validation);
        if (currentPassword != null && newPassword != null && newPassword.equals(currentPassword)) {
            validation.add("newPassword", ErrorCodes.PASSWORD_UNCHANGED);
        }
        validation.throwIfInvalid();
        authentication.changePassword(currentPassword, newPassword);
        try {
            ensureAdministratorAuthorities(authentication.currentUser());
        } catch (RuntimeException failure) {
            LOG.warn("Benutzerstatus nach Passwortwechsel konnte nicht geladen werden: {}", failure.getClass().getName());
        }
    }

    private void ensureAdministratorAuthorities(AuthenticatedUser user) {
        if (!user.canManageClients() || user.passwordChangeRequired()) return;
        long started = System.nanoTime();
        try {
            access.ensureAuthorities();
        } catch (RuntimeException failure) {
            LOG.warn("Rechte-Bootstrap nach Administratoranmeldung fehlgeschlagen: {}", failure.getClass().getName());
        } finally {
            LOG.info("Rechte-Bootstrap nach Administratoranmeldung beendet: Dauer={}ms",
                    java.util.concurrent.TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started));
        }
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
