package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.TestPasswordHasher;
import de.oopexpert.security.bootstrap.SecurityAssembly;
import de.oopexpert.security.bootstrap.SecurityConfig;
import de.oopexpert.security.domain.model.SecurityDefaults;
import de.oopexpert.security.ports.inbound.SecurityUseCase;
import de.oopexpert.security.ports.inbound.command.ChangeOwnPasswordCommand;
import de.oopexpert.security.ports.inbound.command.LoginCommand;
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
