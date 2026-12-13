package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.identity.PasswordChangeRequiredException;
import de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class ClientAccessBootstrapTest {

    @Test
    void refusesNonAdministratorsAndStartupNeverRuns() {
        AtomicInteger calls = new AtomicInteger();
        ClientAccessService service = service(new AuthenticatedUser("normal", false, false, false), calls, false);

        assertThrows(AccessDeniedException.class, service::ensureAuthorities);
        assertEquals(0, calls.get(), "ohne Routeneinstieg und Serviceaufruf erfolgt kein Bootstrap beim Start");
    }

    @Test
    void refusesNonAdministratorEvenWhenUserReadIsGranted() {
        AtomicInteger calls = new AtomicInteger();
        ClientAccessService service = service(new AuthenticatedUser("ordinary_user", false, true, false), calls, false);

        assertThrows(AccessDeniedException.class, service::ensureAuthorities);
        assertEquals(0, calls.get());
    }

    @Test
    void refusesBootstrapWhenClientManagementFlagIsNotGranted() {
        AtomicInteger calls = new AtomicInteger();
        ClientAccessService service = service(new AuthenticatedUser("security_admin", false, true, false), calls, false);

        assertThrows(AccessDeniedException.class, service::ensureAuthorities);
        assertEquals(0, calls.get());
    }

    @Test
    void pendingPasswordChangePrecedesAdministratorPermissionCheck() {
        AtomicInteger calls = new AtomicInteger();
        ClientAccessService service = service(new AuthenticatedUser("security_admin", true, false, false), calls, false);

        assertThrows(PasswordChangeRequiredException.class, service::ensureAuthorities);
        assertEquals(0, calls.get());
    }

    @Test
    void mapsLibraryFailureToRightsSetupUnavailableAndPreservesNoTechnicalMessage() {
        AtomicInteger calls = new AtomicInteger();
        ClientAccessService service = service(new AuthenticatedUser("security_admin", false, true, true), calls, true);

        RightsSetupUnavailableException error = assertThrows(RightsSetupUnavailableException.class,
                service::ensureAuthorities);
        assertEquals("RIGHTS_SETUP_UNAVAILABLE", error.getMessage());
        assertEquals(1, calls.get());
    }

    @Test
    private static ClientAccessService service(AuthenticatedUser user, AtomicInteger calls, boolean fail) {
        ClientAccessPort access = new ClientAccessPort() {
            @Override public void ensureAuthorities() {
                calls.incrementAndGet();
                if (fail) throw new RightsSetupUnavailableException(new IllegalStateException("private failure detail"));
            }
            @Override public boolean canManage(long clientId) { return false; }
            @Override public boolean canInspect(long clientId) { return false; }
        };
        return new ClientAccessService(authentication(user), access);
    }

    private static AuthenticationPort authentication(AuthenticatedUser user) {
        return new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return user; }
        };
    }
}
