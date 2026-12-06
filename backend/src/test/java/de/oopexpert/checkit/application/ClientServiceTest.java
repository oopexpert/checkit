package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.domain.AccessDeniedException;
import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.checkit.domain.Client;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.RightsSetupUnavailableException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class ClientServiceTest {
    private final List<Client> saved = new ArrayList<>();
    private boolean failRegister;
    private boolean failSetup;
    private int repositoryReads;
    private final List<String> operations = new ArrayList<>();

    @Test void checksPermissionBeforeNameValidation() {
        ClientService service = service(new AuthenticatedUser("manager", false, false, false), access(), repository());
        assertThrows(AccessDeniedException.class, () -> service.create(""));
        assertEquals(0, repositoryReads);
    }

    @Test void validatesNameBeforeRightsBootstrapButAfterPermissionCheck() {
        ClientAccessPort access = new ClientAccessPort() {
            @Override public void ensureAuthorities() { operations.add("bootstrap"); }
        };
        ClientService service = service(admin(), access, repository());
        assertThrows(de.oopexpert.checkit.domain.ValidationException.class, () -> service.create("."));
        assertTrue(operations.isEmpty(), "invalid input must not trigger the expensive security bootstrap");
        assertEquals(0, repositoryReads);
    }

    @Test void validatesNameRulesAndNormalizedDuplicateKey() {
        ClientService service = service(admin(), access(), repository());
        service.create("Acme");
        var duplicate = assertThrows(de.oopexpert.checkit.domain.ValidationException.class,
                () -> service.create(" acme "));
        assertEquals("CLIENT_ALREADY_EXISTS", duplicate.code());
        assertEquals("NAME_TAKEN", duplicate.fieldErrors().getFirst().code());

        service.create("Café");
        var canonicallyEquivalent = assertThrows(de.oopexpert.checkit.domain.ValidationException.class,
                () -> service.create("Cafe\u0301"));
        assertEquals("CLIENT_ALREADY_EXISTS", canonicallyEquivalent.code());
    }

    @Test void sortsWithGermanCollator() {
        ClientService service = service(admin(), access(), repository());
        saved.add(new Client(1, ClientName.from("Zebra")));
        saved.add(new Client(2, ClientName.from("Ähre")));
        saved.add(new Client(3, ClientName.from("Apfel")));
        assertEquals(List.of("Ähre", "Apfel", "Zebra"), service.list().stream().map(ClientService.ClientView::name).toList());
    }

    @Test void compensatesIfSecuredObjectRegistrationFailsInUnregisterThenDeleteOrder() {
        failRegister = true;
        ClientService service = service(admin(), access(), repository());
        assertThrows(IllegalStateException.class, () -> service.create("Acme"));
        assertTrue(saved.isEmpty());
        assertEquals(List.of("create", "register", "unregister", "delete"), operations);
    }

    @Test void refusesCreationWhenRightsSetupIsUnavailable() {
        ClientAccessPort unavailable = new ClientAccessPort() {
            @Override public void ensureAuthorities() {
                throw new RightsSetupUnavailableException(new IllegalStateException());
            }
        };
        ClientService service = service(admin(), unavailable, repository());
        assertThrows(RightsSetupUnavailableException.class, () -> service.create("Acme"));
        assertTrue(saved.isEmpty());
        assertEquals(0, repositoryReads);
    }

    private ClientRepositoryPort repository() {
        return new ClientRepositoryPort() {
            @Override public Optional<Client> findByNameKey(String key) {
                repositoryReads++;
                return saved.stream().filter(client -> client.name().key().equals(key)).findFirst();
            }
            @Override public List<Client> findAll() { return List.copyOf(saved); }
            @Override public Client create(String name, String key, String username) {
                operations.add("create");
                Client client = new Client(saved.size() + 1L, new ClientName(name, key));
                saved.add(client);
                return client;
            }
            @Override public void delete(long id) {
                operations.add("delete");
                saved.removeIf(client -> client.id() == id);
            }
        };
    }

    private ClientAccessPort access() {
        return new ClientAccessPort() {
            @Override public void ensureAuthorities() {
                if (failSetup) throw new RightsSetupUnavailableException(new IllegalStateException());
            }
            @Override public void registerClient(long id) {
                operations.add("register");
                if (failRegister) throw new IllegalStateException("registration");
            }
            @Override public void unregisterClient(long id) { operations.add("unregister"); }
        };
    }

    private static ClientService service(AuthenticatedUser user, ClientAccessPort access, ClientRepositoryPort repository) {
        return new ClientService(new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return user; }
        }, access, repository);
    }

    private static AuthenticatedUser admin() { return new AuthenticatedUser("security_admin", false, true, true); }
}
