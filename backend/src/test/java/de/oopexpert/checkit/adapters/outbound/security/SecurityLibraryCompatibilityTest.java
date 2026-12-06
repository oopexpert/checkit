package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.TestPasswordHasher;
import de.oopexpert.security.bootstrap.SecurityAssembly;
import de.oopexpert.security.bootstrap.SecurityConfig;
import de.oopexpert.security.domain.model.SecurityDefaults;
import de.oopexpert.security.ports.inbound.SecurityUseCase;
import de.oopexpert.security.ports.inbound.command.ChangeOwnPasswordCommand;
import de.oopexpert.security.ports.inbound.command.CreateUserCommand;
import de.oopexpert.security.ports.inbound.command.GrantPermissionCommand;
import de.oopexpert.security.ports.inbound.command.LoginCommand;
import de.oopexpert.security.domain.model.ids.SubjectId;
import de.oopexpert.security.ports.inbound.view.LoginSessionView;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import org.junit.jupiter.api.Test;

/**
 * AC9 (Risiko R4): {@code security:1.0.0} ist fuer Java 17 uebersetzt; dieser Test belegt, dass sie unter dem laufenden JDK
 * (mindestens 21) geladen und im In-Memory-Modus grundlegend genutzt werden kann.
 */
class SecurityLibraryCompatibilityTest {

    private static final int CLASS_FILE_MAJOR_JAVA_17 = 61;
    private static final String INITIAL_PASSWORD = "Dummy-Initial-Passwort-1";
    private static final String NEW_PASSWORD = "Dummy-Neues-Passwort-2";

    @Test
    void libraryBuiltForJava17RunsUnderTheCurrentJdk() throws IOException {
        assertTrue(Runtime.version().feature() >= 21, "Test muss unter JDK 21+ laufen: " + Runtime.version());
        assertEquals(CLASS_FILE_MAJOR_JAVA_17, majorVersionOf(SecurityAssembly.class));
    }

    @Test
    void inMemoryAssemblySupportsLoginAndPasswordChange() {
        de.oopexpert.checkit.support.TestPasswordHasher.enabled(true);
        SecurityConfig config = SecurityConfig.defaults()
                .withInitialAdminPassword(INITIAL_PASSWORD)
                .withPasswordHasher(new TestPasswordHasher());
        SecurityAssembly assembly = SecurityAssembly.create(config);
        SecurityUseCase security = assembly.useCase();

        LoginSessionView session = security.login(new LoginCommand(SecurityDefaults.ADMIN_USERNAME, INITIAL_PASSWORD));
        assertEquals(SecurityDefaults.ADMIN_USERNAME, session.username());

        org.junit.jupiter.api.Assertions.assertThrows(
                de.oopexpert.security.domain.model.exception.PasswordChangeRequiredException.class, security::getUsers);

        security.changeOwnPassword(new ChangeOwnPasswordCommand(INITIAL_PASSWORD, NEW_PASSWORD));
        assertEquals(1, security.getUsers().size());
        security.logout();
        de.oopexpert.checkit.support.TestPasswordHasher.enabled(false);

        LoginSessionView again = security.login(new LoginCommand(SecurityDefaults.ADMIN_USERNAME, NEW_PASSWORD));
        assertEquals(SecurityDefaults.ADMIN_USERNAME, again.username());
        assertEquals(1, security.getUsers().size());
        security.logout();
    }

    @Test
    void lastAdministratorCannotDeleteOwnAccountAndStateRemainsUnchanged() {
        de.oopexpert.checkit.support.TestPasswordHasher.enabled(true);
        String initialAdminPassword = "Dummy-Initial-Admin-Password-1";
        String adminPassword = "Dummy-Changed-Admin-Password-2";
        SecurityAssembly assembly = SecurityAssembly.create(SecurityConfig.defaults()
                .withInitialAdminPassword(initialAdminPassword)
                .withPasswordHasher(new TestPasswordHasher()));
        SecurityUseCase security = assembly.useCase();
        security.login(new LoginCommand(SecurityDefaults.ADMIN_USERNAME, initialAdminPassword));
        security.changeOwnPassword(new ChangeOwnPasswordCommand(initialAdminPassword, adminPassword));
        var seedAdmin = security.getUsers().stream().filter(user -> user.name().equals(SecurityDefaults.ADMIN_USERNAME)).findFirst().orElseThrow();
        var adminRole = security.getRoles().stream().filter(role -> role.name().equals("Security Administrator")).findFirst().orElseThrow();
        var secondAdmin = security.createUser(new CreateUserCommand("second_admin", "Dummy-Second-Admin-Password-3"));
        security.grantPermission(new GrantPermissionCommand(SubjectId.of(secondAdmin.id()), adminRole.authorityId(), assembly.rootTarget()));
        security.logout();
        security.login(new LoginCommand("second_admin", "Dummy-Second-Admin-Password-3"));
        assertThrows(de.oopexpert.security.domain.model.exception.SystemObjectProtectedException.class,
                () -> security.deleteUser(seedAdmin.id()));
        assertEquals(2, security.getUsers().size());
        security.logout();
        security.login(new LoginCommand(SecurityDefaults.ADMIN_USERNAME, adminPassword));
        security.getPermissions(SubjectId.of(seedAdmin.id())).stream()
                .filter(permission -> permission.authorityId().equals(adminRole.authorityId())
                        && permission.target().equals(assembly.rootTarget()))
                .map(de.oopexpert.security.ports.inbound.view.PermissionView::id)
                .forEach(security::revokePermission);
        security.logout();
        security.login(new LoginCommand("second_admin", "Dummy-Second-Admin-Password-3"));

        assertEquals(2, security.getUsers().size());
        assertThrows(de.oopexpert.security.domain.model.exception.LastAdminDeleteException.class,
                () -> security.deleteUser(secondAdmin.id()));
        assertEquals(2, security.getUsers().size());
        assertTrue(security.getUsers().stream().anyMatch(user -> user.id().equals(secondAdmin.id())));
        assertTrue(security.hasPermission(secondAdmin.subjectId(), adminRole.authorityId(), assembly.rootTarget()));
        de.oopexpert.checkit.support.TestPasswordHasher.enabled(false);
    }

    private static int majorVersionOf(Class<?> type) throws IOException {
        String resource = type.getName().replace('.', '/') + ".class";
        try (InputStream stream = type.getClassLoader().getResourceAsStream(resource);
                DataInputStream data = new DataInputStream(stream)) {
            data.readInt();
            data.readUnsignedShort();
            return data.readUnsignedShort();
        }
    }
}
