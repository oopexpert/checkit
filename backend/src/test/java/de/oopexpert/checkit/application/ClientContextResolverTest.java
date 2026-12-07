package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.domain.AccessDeniedException;
import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.checkit.domain.Client;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.PasswordChangeRequiredException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ClientContextResolverTest {
    @Test
    void checksAdministratorBeforeClientLookup() {
        List<String> operations = new ArrayList<>();
        var resolver = resolver(new AuthenticatedUser("manager", false, false, false), operations, true);

        assertThrows(AccessDeniedException.class, () -> resolver.forAdministrator("foreign-client"));

        assertEquals(List.of("authentication"), operations);
    }

    @Test
    void passwordChangeIsCheckedBeforeRoleAndLookup() {
        List<String> operations = new ArrayList<>();
        var resolver = resolver(new AuthenticatedUser("admin", true, true, true), operations);

        assertThrows(PasswordChangeRequiredException.class, () -> resolver.forAdministrator("Acme"));

        assertEquals(List.of("authentication"), operations);
    }

    @Test
    void resolvesLookupKeyAndReturnsClientSnapshot() {
        List<String> operations = new ArrayList<>();
        var resolver = resolver(new AuthenticatedUser("admin", false, true, true), operations);

        var ref = resolver.forAdministrator("  ACME  ");

        assertEquals(7, ref.id());
        assertEquals("Acme", ref.name());
        assertEquals(de.oopexpert.checkit.domain.ClientRole.MANAGER, ref.role());
        assertEquals(List.of("authentication", "lookup:acme"), operations);
    }

    @Test
    void unknownClientIsNotFoundOnlyAfterAdministratorCheck() {
        List<String> operations = new ArrayList<>();
        var resolver = resolver(new AuthenticatedUser("admin", false, true, true), operations);

        var failure = assertThrows(NotFoundException.class, () -> resolver.forAdministrator("missing"));

        assertEquals("CLIENT_NOT_FOUND", failure.code());
        assertEquals(List.of("authentication", "lookup:missing"), operations);
        assertTrue(operations.indexOf("authentication") < operations.indexOf("lookup:missing"));
    }

    @Test
    void memberWithoutPermissionGetsSameNotFoundAfterPermissionLookup() {
        List<String> operations = new ArrayList<>();
        var resolver = resolver(new AuthenticatedUser("member", false, false, false), operations, true, false);

        var failure = assertThrows(NotFoundException.class, () -> resolver.forMember("Acme"));

        assertEquals("CLIENT_NOT_FOUND", failure.code());
        assertEquals(List.of("authentication", "roles", "lookup:acme"), operations);
    }

    @Test
    void administratorCannotUseMemberContext() {
        List<String> operations = new ArrayList<>();
        var resolver = resolver(new AuthenticatedUser("admin", false, true, true), operations, true);

        assertThrows(AccessDeniedException.class, () -> resolver.forMember("Acme"));
        assertEquals(List.of("authentication"), operations);
    }

    private static ClientContextResolver resolver(AuthenticatedUser user, List<String> operations) {
        return resolver(user, operations, false);
    }

    private static ClientContextResolver resolver(AuthenticatedUser user, List<String> operations, boolean clientExists) {
        return resolver(user, operations, clientExists, true);
    }

    private static ClientContextResolver resolver(AuthenticatedUser user, List<String> operations, boolean clientExists,
            boolean hasMemberRole) {
        AuthenticationPort authentication = new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() {
                operations.add("authentication");
                return user;
            }
        };
        ClientRepositoryPort repository = new ClientRepositoryPort() {
            @Override public Optional<Client> findByNameKey(String key) {
                operations.add("lookup:" + key);
                return key.equals("acme") || clientExists
                        ? Optional.of(new Client(7, ClientName.from("Acme"))) : Optional.empty();
            }
        };
        return new ClientContextResolver(authentication, repository, new ClientAccessPort() {
            @Override public Map<Long, de.oopexpert.checkit.domain.ClientRole> myClientRoles() {
                operations.add("roles");
                return hasMemberRole ? Map.of(7L, de.oopexpert.checkit.domain.ClientRole.MANAGER) : Map.of();
            }
        });
    }
}
