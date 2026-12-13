package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.*;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.UserAdministrationPort;

import java.util.*;
import org.junit.jupiter.api.Test;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.identity.OwnAccountProtectedException;
import de.oopexpert.checkit.domain.identity.User;
import de.oopexpert.checkit.domain.shared.AlreadyExistsException;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.ValidationException;

class UserAdministrationServiceTest {
    @Test void refusesNonManagersBeforeRepositoryOrInputValidation() {
        var users = new RecordingUsers(); var auth = new RecordingAuth(false);
        var service = new UserAdministrationService(users, auth);
        assertThrows(AccessDeniedException.class, () -> service.create("!", "short"));
        assertEquals(0, users.calls);
    }

    @Test void sortsCaseInsensitivelyAndMarksCurrentUser() {
        var users = new RecordingUsers(); users.rows.addAll(List.of(new User("zeta", false), new User("Anna", true), new User("anna2", false)));
        var result = new UserAdministrationService(users, new RecordingAuth(true)).list();
        assertEquals(List.of("Anna", "anna2", "zeta"), result.stream().map(UserAdministrationService.UserView::username).toList());
        assertTrue(result.getFirst().self());
    }

    @Test void validatesUsernameAndPasswordTogetherAndNormalizesBeforeCreation() {
        var users = new RecordingUsers(); var service = new UserAdministrationService(users, new RecordingAuth(true));
        var errors = assertThrows(ValidationException.class, () -> service.create("new", "short"));
        assertEquals(List.of("username:USERNAME_RESERVED", "initialPassword:PASSWORD_TOO_SHORT"),
                errors.fieldErrors().stream().map(error -> error.field() + ":" + error.code()).toList());
        var created = service.create(" Anna ", "Initial-Pass-1");
        assertEquals("anna", created.username()); assertTrue(created.passwordChangeRequired());
        assertEquals(List.of("create:anna", "require:anna"), users.events);
    }

    @Test void compensatesIfFlagUpdateFails() {
        var users = new RecordingUsers(); users.failUpdate = true;
        var service = new UserAdministrationService(users, new RecordingAuth(true));
        assertThrows(IllegalStateException.class, () -> service.create("anna", "Initial-Pass-1"));
        assertEquals(List.of("create:anna", "require:anna", "delete:anna"), users.events);
        assertTrue(users.rows.isEmpty());
    }

    @Test void translatesDuplicateToConflictFieldError() {
        var users = new RecordingUsers(); users.rows.add(new User("anna", false));
        var error = assertThrows(ValidationException.class,
                () -> new UserAdministrationService(users, new RecordingAuth(true)).create("Anna", "Initial-Pass-1"));
        assertEquals("USER_ALREADY_EXISTS", error.code());
        assertEquals("USERNAME_TAKEN", error.fieldErrors().getFirst().code());
    }

    @Test void checksPermissionBeforeUserLookupOrPasswordValidation() {
        var users = new RecordingUsers();
        var error = assertThrows(AccessDeniedException.class,
                () -> new UserAdministrationService(users, new RecordingAuth(false)).resetPassword("missing", "short"));
        assertEquals("FORBIDDEN", error.getMessage());
        assertEquals(0, users.calls);
    }

    @Test void protectsOwnAccountBeforeLookupAndValidation() {
        var users = new RecordingUsers(); users.rows.add(new User("anna", false));
        assertThrows(OwnAccountProtectedException.class,
                () -> new UserAdministrationService(users, new AuthenticationPort() {
                    @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("anna", false, true, false); }
                }).resetPassword(" ANNA ", "short"));
        assertEquals(0, users.calls);
    }

    @Test void reportsMissingUserBeforeValidatingPassword() {
        var users = new RecordingUsers();
        assertEquals("USER_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> new UserAdministrationService(users, new RecordingAuth(true)).resetPassword("missing", "short")).code());
        assertEquals(1, users.calls);
    }

    @Test void deleteRequiresPermissionBeforeLookupAndProtectsOwnAccountBeforeLookup() {
        var users = new RecordingUsers();
        var denied = assertThrows(AccessDeniedException.class,
                () -> new UserAdministrationService(users, new RecordingAuth(false)).delete("missing"));
        assertEquals("FORBIDDEN", denied.getMessage());
        assertEquals(0, users.calls);

        var self = assertThrows(OwnAccountProtectedException.class,
                () -> new UserAdministrationService(users, new RecordingAuth(true)).delete(" anna "));
        assertEquals("OWN_ACCOUNT_PROTECTED", self.getMessage());
        assertEquals(0, users.calls);
    }

    @Test void deleteChecksExistenceBeforeCallingRepositoryAndDeletesExistingUser() {
        var users = new RecordingUsers();
        var service = new UserAdministrationService(users, new RecordingAuth(true));
        assertEquals("USER_NOT_FOUND", assertThrows(NotFoundException.class, () -> service.delete("missing")).code());
        assertEquals(List.of("find:missing"), users.events);

        users.events.clear();
        users.rows.add(new User("other", false));
        service.delete(" OTHER ");
        assertEquals(List.of("find:other", "delete:other"), users.events);
    }

    @Test void validatesPasswordThenUpdatesAndRevokesInOrder() {
        var users = new RecordingUsers(); users.rows.add(new User("other", false));
        var service = new UserAdministrationService(users, new RecordingAuth(true));
        var invalid = assertThrows(ValidationException.class, () -> service.resetPassword("other", "short"));
        assertEquals("newInitialPassword", invalid.fieldErrors().getFirst().field());
        assertEquals(List.of("find:other"), users.events);
        users.events.clear();
        service.resetPassword("other", "New-Initial-Password-1");
        assertEquals(List.of("find:other", "reset:other"), users.events);
    }

    private static class RecordingAuth extends AuthenticationPort {
        private final boolean manager;
        RecordingAuth(boolean manager) { this.manager = manager; }
        @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("Anna", false, manager, false); }
    }
    private static class RecordingUsers extends UserAdministrationPort {
        final List<User> rows = new ArrayList<>(); final List<String> events = new ArrayList<>(); int calls; boolean failUpdate;
        @Override public List<User> list() { calls++; return List.copyOf(rows); }
        @Override public Optional<User> find(String name) { calls++; events.add("find:" + name); return rows.stream().filter(user -> user.username().equals(name)).findFirst(); }
        @Override public User create(String name, String password) { calls++; events.add("create:" + name); if (rows.stream().anyMatch(user -> user.username().equals(name))) throw new AlreadyExistsException("USER_ALREADY_EXISTS"); User u = new User(name, false); rows.add(u); return u; }
        @Override public void requirePasswordChange(String name, String password) { calls++; events.add("require:" + name); if (failUpdate) throw new IllegalStateException("update failure"); rows.replaceAll(u -> u.username().equals(name) ? new User(name, true) : u); }
        @Override public void resetPassword(String name, String password) { calls++; events.add("reset:" + name); }
        @Override public void delete(String name) { calls++; events.add("delete:" + name); rows.removeIf(u -> u.username().equals(name)); }
    }
}
