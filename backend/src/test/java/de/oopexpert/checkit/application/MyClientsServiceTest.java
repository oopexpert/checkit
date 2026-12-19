package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.client.Client;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRole;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class MyClientsServiceTest {
    @Test
    void administratorIsRejectedBeforePermissionAndRepositoryReads() {
        List<String> operations = new ArrayList<>();
        MyClientsService service = service(new AuthenticatedUser("admin", false, true, true), Map.of(), operations);

        assertThrows(AccessDeniedException.class, service::list);
        assertEquals(List.of("authentication"), operations);
    }

    @Test
    void listsOnlyAssignedClientsWithManagerPrecedenceAndGermanOrdering() {
        Map<Long, ClientRole> roles = Map.of(1L, ClientRole.INSPECTOR, 2L, ClientRole.MANAGER,
                3L, ClientRole.ASSOCIATE);
        var service = service(new AuthenticatedUser("member", false, false, false), roles, new ArrayList<>());

        assertEquals(List.of(new MyClientsService.MyClientView("Ähre", ClientRole.ASSOCIATE),
                new MyClientsService.MyClientView("Beta", ClientRole.MANAGER),
                new MyClientsService.MyClientView("Gamma", ClientRole.INSPECTOR)), service.list());
    }

    @Test
    void emptyAssignmentsProduceEmptyList() {
        var service = service(new AuthenticatedUser("member", false, false, false), Map.of(), new ArrayList<>());
        assertTrue(service.list().isEmpty());
    }

    private static MyClientsService service(AuthenticatedUser user, Map<Long, ClientRole> roles, List<String> operations) {
        AuthenticationPort authentication = new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { operations.add("authentication"); return user; }
        };
        ClientAccessPort access = new ClientAccessPort() {
            @Override public Map<Long, ClientRole> myClientRoles() { operations.add("roles"); return roles; }
        };
        ClientRepositoryPort repository = new ClientRepositoryPort() {
            private final List<Client> clients = List.of(new Client(1, ClientName.from("Gamma")),
                    new Client(2, ClientName.from("Beta")), new Client(3, ClientName.from("Ähre")),
                    new Client(99, ClientName.from("Foreign")));
            @Override public List<Client> findByIds(Collection<Long> ids) {
                operations.add("findByIds");
                return clients.stream().filter(client -> ids.contains(client.id())).toList();
            }
            @Override public Optional<Client> findByNameKey(String key) {
                return clients.stream().filter(client -> client.name().key().equals(key)).findFirst();
            }
        };
        var resolver = new ClientContextResolver(authentication, repository, access);
        return new MyClientsService(resolver, access, repository);
    }
}
