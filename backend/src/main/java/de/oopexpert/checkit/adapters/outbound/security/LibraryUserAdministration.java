package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.UserAdministrationPort;
import de.oopexpert.checkit.domain.identity.User;
import de.oopexpert.oopdi.annotation.Injectable;
import de.oopexpert.security.ports.inbound.command.CreateUserCommand;
import de.oopexpert.security.ports.inbound.command.UpdateUserCommand;
import de.oopexpert.security.ports.inbound.command.RevokeUserCliSessionsCommand;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "prod")
public class LibraryUserAdministration extends UserAdministrationPort {
    private final LibrarySecurity security;
    private final SecurityExceptionTranslator translator;

    public LibraryUserAdministration(LibrarySecurity security, SecurityExceptionTranslator translator) {
        this.security = security;
        this.translator = translator;
    }

    @Override public List<User> list() {
        try { return security.useCase().getUsers().stream().map(this::map).toList(); }
        catch (RuntimeException failure) { throw translator.translate(failure); }
    }

    @Override public Optional<User> find(String username) {
        try { return security.useCase().getUsers().stream().filter(view -> view.name().equals(username)).findFirst().map(this::map); }
        catch (RuntimeException failure) { throw translator.translate(failure); }
    }

    @Override public User create(String username, String initialPassword) {
        try { return map(security.useCase().createUser(new CreateUserCommand(username, initialPassword))); }
        catch (RuntimeException failure) { throw translator.translate(failure, SecurityExceptionTranslator.Operation.USER_CREATE); }
    }

    @Override public void requirePasswordChange(String username, String initialPassword) {
        try {
            var user = security.useCase().getUsers().stream().filter(view -> view.name().equals(username)).findFirst()
                    .orElseThrow(() -> new de.oopexpert.checkit.domain.shared.NotFoundException(ErrorCodes.USER_NOT_FOUND));
            security.useCase().updateUser(new UpdateUserCommand(user.id(), username, initialPassword));
        } catch (RuntimeException failure) { throw translator.translate(failure); }
    }

    @Override public void resetPassword(String username, String newInitialPassword) {
        try {
            var user = security.useCase().getUsers().stream().filter(view -> view.name().equals(username)).findFirst()
                    .orElseThrow(() -> new de.oopexpert.checkit.domain.shared.NotFoundException(ErrorCodes.USER_NOT_FOUND));
            security.useCase().updateUser(new UpdateUserCommand(user.id(), username, newInitialPassword));
            security.useCase().revokeUserCliSessions(new RevokeUserCliSessionsCommand(user.id()));
        } catch (de.oopexpert.checkit.domain.shared.NotFoundException missing) { throw missing; }
        catch (RuntimeException failure) { throw translator.translate(failure, SecurityExceptionTranslator.Operation.PASSWORD_RESET); }
    }

    @Override public void delete(String username) {
        try {
            var user = security.useCase().getUsers().stream().filter(view -> view.name().equals(username)).findFirst()
                    .orElseThrow(() -> new de.oopexpert.checkit.domain.shared.NotFoundException(ErrorCodes.USER_NOT_FOUND));
            security.useCase().deleteUser(user.id());
        } catch (de.oopexpert.checkit.domain.shared.NotFoundException missing) { throw missing; }
        catch (RuntimeException failure) { throw translator.translate(failure); }
    }

    private User map(de.oopexpert.security.ports.inbound.view.UserView view) {
        return new User(view.name(), view.passwordChangeRequired());
    }
}
