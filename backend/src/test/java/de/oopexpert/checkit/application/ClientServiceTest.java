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
import de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException;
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
        assertThrows(de.oopexpert.checkit.domain.shared.ValidationException.class, () -> service.create("."));
        assertTrue(operations.isEmpty(), "invalid input must not trigger the expensive security bootstrap");
        assertEquals(0, repositoryReads);
    }

    @Test void validatesNameRulesAndNormalizedDuplicateKey() {
        ClientService service = service(admin(), access(), repository());
        service.create("Acme");
        var duplicate = assertThrows(de.oopexpert.checkit.domain.shared.ValidationException.class,
                () -> service.create(" acme "));
        assertEquals("CLIENT_ALREADY_EXISTS", duplicate.code());
        assertEquals("NAME_TAKEN", duplicate.fieldErrors().getFirst().code());

        service.create("Café");
        var canonicallyEquivalent = assertThrows(de.oopexpert.checkit.domain.shared.ValidationException.class,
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

    @Test void renameConflictsOnlyWithOtherClients() {
        ClientService service = service(admin(), access(), repository());
        service.create("Acme");
        service.create("Other");
        var duplicate = assertThrows(de.oopexpert.checkit.domain.shared.ValidationException.class,
                () -> service.rename("Acme", "Other", 0));
        assertEquals("CLIENT_ALREADY_EXISTS", duplicate.code());
        assertEquals("NAME_TAKEN", duplicate.fieldErrors().getFirst().code());
    }

    @Test void allowsCaseChangeOfSameClient() {
        ClientService service = service(admin(), access(), repository());
        service.create("acme");
        var renamed = service.rename("ACME", "ACME", 0);
        assertEquals("ACME", renamed.name());
        assertEquals(1, renamed.version());
    }

    @Test void unchangedNameIsNoOp() {
        ClientService service = service(admin(), access(), repository());
        service.create("Acme");
        var original = service.rename("Acme", " Acme ", 88);
        assertEquals("Acme", original.name());
        assertEquals(0, original.version());
    }

    @Test void staleVersionCannotRenameClient() {
        ClientService service = service(admin(), access(), repository());
        service.create("Acme");
        service.rename("Acme", "Current", 0);
        assertThrows(de.oopexpert.checkit.domain.shared.VersionConflictException.class,
                () -> service.rename("Current", "Stale", 0));
    }

    @Test void renameChecksPermissionBeforeValidationBeforeObjectLookup() {
        ClientService denied = service(new AuthenticatedUser("manager", false, false, false), access(), repository());
        assertThrows(AccessDeniedException.class, () -> denied.rename("missing", "", 0));
        assertEquals(0, repositoryReads);

        ClientService administrator = service(admin(), access(), repository());
        assertThrows(de.oopexpert.checkit.domain.shared.ValidationException.class,
                () -> administrator.rename("missing", "", 0));
        assertEquals(0, repositoryReads);
        assertThrows(de.oopexpert.checkit.domain.shared.NotFoundException.class,
                () -> administrator.rename("missing", "Valid", 0));
        assertEquals(1, repositoryReads);
    }

    @Test void renameDoesNotChangeSecuredObjectRegistration() {
        List<String> accessOperations = new ArrayList<>();
        ClientAccessPort recordingAccess = new ClientAccessPort() {
            @Override public void ensureAuthorities() { accessOperations.add("ensureAuthorities"); }
            @Override public void registerClient(long id) { accessOperations.add("registerClient"); }
            @Override public void unregisterClient(long id) { accessOperations.add("unregisterClient"); }
        };
        ClientService service = service(admin(), recordingAccess, repository());
        service.create("Acme");
        accessOperations.clear();

        service.rename("Acme", "Renamed", 0);

        assertTrue(accessOperations.isEmpty(), "rename darf keine ClientAccessPort-Operation aufrufen");
        assertEquals("Renamed", saved.getFirst().name().value());
    }

    @Test void clientDetailReturnsCountsAfterAdministratorCheckAndLookup() {
        ClientRepositoryPort repository = repository();
        ClientRepositoryPort counted = new ClientRepositoryPort() {
            @Override public Optional<Client> findByNameKey(String key) { return repository.findByNameKey(key); }
            @Override public de.oopexpert.checkit.domain.client.ClientContentCounts countContent(long clientId) {
                operations.add("count:" + clientId);
                return new de.oopexpert.checkit.domain.client.ClientContentCounts(5, 8, 40, 2, 1, 3);
            }
        };
        ClientService service = service(admin(), access(), counted);
        saved.add(new Client(7, ClientName.from("Acme")));

        var detail = service.findDetail("Acme");

        assertEquals("Acme", detail.name());
        assertEquals(new ClientService.ClientDetail.Counts(2, 1, 5, 8, 40, 3), detail.counts());
        assertEquals(List.of("count:7"), operations);
    }

    private ClientRepositoryPort repository() {
        return new ClientRepositoryPort() {
            @Override public Optional<Client> findByNameKey(String key) {
                repositoryReads++;
                return saved.stream().filter(client -> client.name().key().equals(key)).findFirst();
            }
            @Override public Optional<Client> findById(long id) {
                return saved.stream().filter(client -> client.id() == id).findFirst();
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
            @Override public Client rename(long id, String name, String key, String username, long expectedVersion) {
                operations.add("rename");
                Client current = findById(id).orElseThrow();
                if (current.version() != expectedVersion) throw new de.oopexpert.checkit.domain.shared.VersionConflictException();
                Client updated = new Client(id, new ClientName(name, key), current.version() + 1);
                saved.set(saved.indexOf(current), updated);
                return updated;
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
        var authentication = new de.oopexpert.checkit.AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return user; }
        };
        return new ClientService(authentication, access, repository,
                new ClientContextResolver(authentication, repository, access));
    }

    private static AuthenticatedUser admin() { return new AuthenticatedUser("security_admin", false, true, true); }
}
