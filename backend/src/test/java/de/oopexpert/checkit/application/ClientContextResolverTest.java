package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.client.Client;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.identity.PasswordChangeRequiredException;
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
        assertEquals(de.oopexpert.checkit.domain.client.ClientRole.MANAGER, ref.role());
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

    @Test
    void managerContextChecksRoleBeforeLookupAndHidesForeignClients() {
        List<String> operations = new ArrayList<>();
        var manager = new ClientContextResolver(authentication(new AuthenticatedUser("manager", false, false, false),
                operations), repository(operations, true), access(operations, Map.of(7L,
                        de.oopexpert.checkit.domain.client.ClientRole.MANAGER)));
        assertEquals(de.oopexpert.checkit.domain.client.ClientRole.MANAGER, manager.forManager("Acme").role());
        assertEquals(List.of("authentication", "roles", "lookup:acme"), operations);

        operations.clear();
        var foreign = new ClientContextResolver(authentication(new AuthenticatedUser("member", false, false, false),
                operations), repository(operations, false), access(operations, Map.of()));
        var missing = assertThrows(NotFoundException.class, () -> foreign.forManager("missing"));
        assertEquals("CLIENT_NOT_FOUND", missing.code());
        assertEquals(List.of("authentication", "roles", "lookup:missing"), operations);
    }

    @Test
    void administratorAndInspectorAreRejectedForManagerContext() {
        List<String> operations = new ArrayList<>();
        var admin = resolver(new AuthenticatedUser("admin", false, true, true), operations, true);
        assertThrows(AccessDeniedException.class, () -> admin.forManager("Acme"));
        assertEquals(List.of("authentication"), operations);

        operations.clear();
        var inspector = new ClientContextResolver(authentication(
                new AuthenticatedUser("inspector", false, false, false), operations), repository(operations, true),
                access(operations, Map.of(7L, de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR)));
        assertThrows(AccessDeniedException.class, () -> inspector.forManager("Acme"));
        assertEquals(List.of("authentication", "roles", "lookup:acme"), operations);
    }

    @Test
    void managerContextChecksPasswordChangeBeforeRoleLookup() {
        List<String> operations = new ArrayList<>();
        var resolver = resolver(new AuthenticatedUser("manager", true, false, false), operations, true);

        assertThrows(PasswordChangeRequiredException.class, () -> resolver.forManager("Acme"));
        assertEquals(List.of("authentication"), operations);
    }

    @Test
    void inspectorContextAllowsManagerAndInspectorButRejectsAssociateBeforeProtectedWork() {
        List<String> operations = new ArrayList<>();
        var manager = new ClientContextResolver(authentication(
                new AuthenticatedUser("manager", false, false, false), operations), repository(operations, true),
                access(operations, Map.of(7L, de.oopexpert.checkit.domain.client.ClientRole.MANAGER)));
        assertEquals(de.oopexpert.checkit.domain.client.ClientRole.MANAGER, manager.forInspector("Acme").role());

        operations.clear();
        var inspector = new ClientContextResolver(authentication(
                new AuthenticatedUser("inspector", false, false, false), operations), repository(operations, true),
                access(operations, Map.of(7L, de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR)));
        assertEquals(de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR, inspector.forInspector("Acme").role());

        operations.clear();
        var associate = new ClientContextResolver(authentication(
                new AuthenticatedUser("associate", false, false, false), operations), repository(operations, true),
                access(operations, Map.of(7L, de.oopexpert.checkit.domain.client.ClientRole.ASSOCIATE)));
        assertEquals("FORBIDDEN", assertThrows(AccessDeniedException.class,
                () -> associate.forInspector("Acme")).code());
        assertEquals(List.of("authentication", "roles", "lookup:acme"), operations);
    }

    private static AuthenticationPort authentication(AuthenticatedUser user, List<String> operations) {
        return new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { operations.add("authentication"); return user; }
        };
    }

    private static ClientRepositoryPort repository(List<String> operations, boolean clientExists) {
        return new ClientRepositoryPort() {
            @Override public Optional<Client> findByNameKey(String key) {
                operations.add("lookup:" + key);
                return clientExists ? Optional.of(new Client(7, ClientName.from("Acme"))) : Optional.empty();
            }
        };
    }

    private static ClientAccessPort access(List<String> operations,
            Map<Long, de.oopexpert.checkit.domain.client.ClientRole> roles) {
        return new ClientAccessPort() {
            @Override public Map<Long, de.oopexpert.checkit.domain.client.ClientRole> myClientRoles() {
                operations.add("roles");
                return roles;
            }
        };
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
            @Override public Map<Long, de.oopexpert.checkit.domain.client.ClientRole> myClientRoles() {
                operations.add("roles");
                return hasMemberRole ? Map.of(7L, de.oopexpert.checkit.domain.client.ClientRole.MANAGER) : Map.of();
            }
        });
    }
}
