package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.oopdi.annotation.Injectable;
import de.oopexpert.security.domain.model.SecurityAction;
import de.oopexpert.security.domain.model.ids.SubjectId;
import de.oopexpert.security.ports.inbound.command.LoginCommand;
import de.oopexpert.security.ports.inbound.command.ChangeOwnPasswordCommand;
import java.time.Duration;

@Injectable(profiles = "prod")
public class LibraryAuthentication extends AuthenticationPort {

    private static final Duration SESSION_DURATION = Duration.ofHours(8);

    private final LibrarySecurity security;
    private final SecurityExceptionTranslator translator;

    public LibraryAuthentication(LibrarySecurity security, SecurityExceptionTranslator translator) {
        this.security = security;
        this.translator = translator;
    }

    @Override
    public AuthenticatedUser login(String username, String password) {
        try {
            logout();
            security.useCase().login(new LoginCommand(username, password));
        } catch (RuntimeException failure) {
            throw translator.translate(failure);
        }
        return currentUser();
    }

    @Override
    public boolean bind(String token) {
        try {
            return security.tokens().authenticate(token);
        } catch (RuntimeException failure) {
            throw translator.translate(failure);
        }
    }

    @Override
    public String usernameForCurrentSession() {
        try {
            return security.useCase().currentLogin().map(login -> login.username()).orElse(null);
        } catch (RuntimeException failure) {
            throw translator.translate(failure);
        }
    }

    @Override
    public AuthenticatedUser currentUser() {
        de.oopexpert.security.ports.inbound.view.LoginSessionView login;
        try {
            login = security.useCase().currentLogin().orElseThrow(
                    () -> new de.oopexpert.checkit.domain.NotAuthenticatedException("NOT_AUTHENTICATED"));
        } catch (RuntimeException failure) {
            if (failure instanceof de.oopexpert.checkit.domain.NotAuthenticatedException notAuthenticated) throw notAuthenticated;
            throw translator.translate(failure);
        }
        boolean passwordChangeRequired;
        try {
            var user = security.useCase().getUser(login.userId())
                    .orElseThrow(() -> new de.oopexpert.checkit.domain.NotAuthenticatedException("NOT_AUTHENTICATED"));
            passwordChangeRequired = user.passwordChangeRequired();
        } catch (de.oopexpert.security.domain.model.exception.PasswordChangeRequiredException required) {
            passwordChangeRequired = true;
        } catch (RuntimeException failure) {
            if (failure instanceof de.oopexpert.checkit.domain.NotAuthenticatedException notAuthenticated) throw notAuthenticated;
            throw translator.translate(failure);
        }
        boolean canManageUsers = false;
        try {
            if (!passwordChangeRequired) {
                var readRight = security.useCase().getRights().stream()
                        .filter(right -> right.name().equals(SecurityAction.USER_READ.rightName())).findFirst();
                canManageUsers = readRight.isPresent() && security.useCase().hasPermission(
                        SubjectId.of(login.userId()), readRight.orElseThrow().authorityId(), security.rootTarget());
            }
        } catch (RuntimeException failure) {
            throw translator.translate(failure);
        }
        return new AuthenticatedUser(login.username(), passwordChangeRequired, canManageUsers);
    }

    @Override
    public void changePassword(String currentPassword, String newPassword) {
        try {
            security.useCase().changeOwnPassword(new ChangeOwnPasswordCommand(currentPassword, newPassword));
        } catch (RuntimeException failure) {
            throw translator.translate(failure, SecurityExceptionTranslator.Operation.PASSWORD_CHANGE);
        }
    }

    @Override
    public void logout() {
        try {
            security.useCase().logout();
        } finally {
            security.tokens().authenticate(null);
        }
    }

    @Override
    public void unbind() {
        try {
            security.tokens().authenticate(null);
            security.useCase().logout();
        } finally {
            security.tokens().authenticate(null);
        }
    }

    @Override
    public String issueToken() {
        return security.tokens().issueToken(SESSION_DURATION);
    }

    @Override
    public void revoke(String token) {
        security.tokens().revoke(token);
    }

    @Override
    public String currentToken() {
        return security.tokens().currentToken().orElse(null);
    }
}
