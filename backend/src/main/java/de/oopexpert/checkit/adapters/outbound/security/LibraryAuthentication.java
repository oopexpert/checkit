package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.AuthorityRefPort;
import de.oopexpert.checkit.domain.client.AuthorityReference;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.identity.SessionToken;
import de.oopexpert.oopdi.annotation.Injectable;
import de.oopexpert.security.domain.model.ids.SubjectId;
import de.oopexpert.security.domain.model.ids.AuthorityId;
import de.oopexpert.security.domain.model.ids.AuthorityType;
import de.oopexpert.security.domain.model.SecurityAction;
import de.oopexpert.security.ports.inbound.command.LoginCommand;
import de.oopexpert.security.ports.inbound.command.ChangeOwnPasswordCommand;
import java.time.Duration;

@Injectable(profiles = "prod")
public class LibraryAuthentication extends AuthenticationPort {

    private static final Duration SESSION_DURATION = Duration.ofHours(8);

    private final LibrarySecurity security;
    private final SecurityExceptionTranslator translator;
    private final AuthorityRefPort references;

    public LibraryAuthentication(LibrarySecurity security, SecurityExceptionTranslator translator, AuthorityRefPort references) {
        this.security = security;
        this.translator = translator;
        this.references = references;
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
    public boolean bind(SessionToken token) {
        try {
            return security.tokens().authenticate(token.value());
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
                    () -> new de.oopexpert.checkit.domain.identity.NotAuthenticatedException(ErrorCodes.NOT_AUTHENTICATED));
        } catch (RuntimeException failure) {
            if (failure instanceof de.oopexpert.checkit.domain.identity.NotAuthenticatedException notAuthenticated) throw notAuthenticated;
            throw translator.translate(failure);
        }
        boolean passwordChangeRequired;
        try {
            var user = security.useCase().getUser(login.userId())
                    .orElseThrow(() -> new de.oopexpert.checkit.domain.identity.NotAuthenticatedException(ErrorCodes.NOT_AUTHENTICATED));
            passwordChangeRequired = user.passwordChangeRequired();
        } catch (de.oopexpert.security.domain.model.exception.PasswordChangeRequiredException required) {
            passwordChangeRequired = true;
        } catch (RuntimeException failure) {
            if (failure instanceof de.oopexpert.checkit.domain.identity.NotAuthenticatedException notAuthenticated) throw notAuthenticated;
            throw translator.translate(failure);
        }
        boolean canManageUsers = false;
        try {
            if (!passwordChangeRequired) {
                canManageUsers = hasUserReadPermission(login.userId()) && hasUserCreatePermission(login.userId());
            }
        } catch (RuntimeException failure) {
            throw translator.translate(failure);
        }
        boolean canManageClients = !passwordChangeRequired && canManageUsers
                && AuthenticationPort.SYSTEM_ADMIN_USERNAME.equals(login.username());
        return new AuthenticatedUser(login.username(), passwordChangeRequired, canManageUsers, canManageClients);
    }

    private boolean hasUserReadPermission(de.oopexpert.security.domain.model.ids.UserId userId) {
        AuthorityReference reference = null;
        try {
            reference = references.findAll().get("RIGHT_USER_READ");
        } catch (RuntimeException ignored) {
            // Resolve through the public security API while the reference table is unavailable.
        }
        if (reference != null && "RIGHT".equals(reference.type())) {
            return security.useCase().hasPermission(SubjectId.of(userId),
                    new AuthorityId(AuthorityType.RIGHT, reference.id()), security.rootTarget());
        }
        return hasPermission(userId, SecurityAction.USER_READ);
    }

    private boolean hasUserCreatePermission(de.oopexpert.security.domain.model.ids.UserId userId) {
        return hasPermission(userId, SecurityAction.USER_CREATE);
    }

    private boolean hasPermission(de.oopexpert.security.domain.model.ids.UserId userId, SecurityAction action) {
        var right = security.useCase().getRights().stream()
                .filter(candidate -> candidate.name().equals(action.rightName())).findFirst();
        return right.isPresent() && security.useCase().hasPermission(
                SubjectId.of(userId), right.orElseThrow().authorityId(), security.rootTarget());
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
    public SessionToken issueToken() {
        return new SessionToken(security.tokens().issueToken(SESSION_DURATION));
    }

    @Override
    public void revoke(SessionToken token) {
        security.tokens().revoke(token.value());
    }
}
