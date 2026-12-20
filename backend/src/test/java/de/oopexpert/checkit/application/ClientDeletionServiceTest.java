package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.client.Client;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class ClientDeletionServiceTest {
    private static final long CLIENT_ID = 7;

    @Test
    void deletesEverythingExactlyOnce() {
        Harness harness = new Harness();
        harness.service.delete("Acme");

        assertEquals(List.of("administrator", "find:acme", "ensureAuthorities",
                "ensureUnregistered:7", "deleteWithSchema:7"), harness.calls);
        assertFalse(harness.repository.clientPresent);
        assertEquals(1, harness.repository.deleteCalls);
    }

    @Test
    void adminOnlyBeforeLookup() {
        Harness harness = new Harness(false);

        assertThrows(AccessDeniedException.class, () -> harness.service.delete("Acme"));

        assertEquals(List.of("administrator"), harness.calls);
    }

    @Test
    void unknownClient404() {
        Harness harness = new Harness();
        harness.repository.clientPresent = false;

        NotFoundException error = assertThrows(NotFoundException.class, () -> harness.service.delete("Missing"));

        assertEquals("CLIENT_NOT_FOUND", error.code());
        assertEquals(List.of("administrator", "find:missing"), harness.calls);
    }

    @Test
    void failureAtEachRemainingStepKeepsClient() {
        for (String failingCall : List.of("ensureAuthorities", "ensureUnregistered:7")) {
            Harness harness = new Harness();
            RuntimeException original = new IllegalStateException(failingCall);
            harness.failures.put(failingCall, original);

            assertSame(original, assertThrows(RuntimeException.class, () -> harness.service.delete("Acme")), failingCall);
            assertTrue(harness.repository.clientPresent, failingCall);

            harness.service.delete("Acme");
            assertFalse(harness.repository.clientPresent, failingCall);
        }
    }

    @Test
    void rowDeletionFailureLeavesClientUnassignedAndRetryCompletes() {
        Harness harness = new Harness();
        RuntimeException failure = new IllegalStateException("database");
        harness.failures.put("deleteWithSchema:7", failure);

        assertSame(failure, assertThrows(RuntimeException.class, () -> harness.service.delete("Acme")));
        assertTrue(harness.repository.clientPresent);
        harness.service.delete("Acme");
        assertFalse(harness.repository.clientPresent);
    }

    private static final class Harness {
        private final List<String> calls = new ArrayList<>();
        private final java.util.Map<String, RuntimeException> failures = new java.util.LinkedHashMap<>();
        private final Repository repository = new Repository();
        private final Access access = new Access();
        private final ClientDeletionService service;

        private Harness() { this(true); }

        private Harness(boolean administrator) {
            AuthenticationPort authentication = new AuthenticationPort() {
                @Override public AuthenticatedUser currentUser() {
                    calls.add("administrator");
                    if (!administrator) throw new AccessDeniedException();
                    return new AuthenticatedUser("security_admin", false, true, true);
                }
            };
            ClientContextResolver contexts = new ClientContextResolver(authentication, repository, access);
            service = new ClientDeletionService(contexts, repository, access);
        }

        private final class Repository extends ClientRepositoryPort {
            private boolean clientPresent = true;
            private int deleteCalls;

            @Override public Optional<Client> findByNameKey(String key) {
                called("find:" + key);
                return clientPresent ? Optional.of(new Client(CLIENT_ID, ClientName.from("Acme"))) : Optional.empty();
            }

            @Override public void deleteWithSchema(long clientId) {
                called("deleteWithSchema:" + clientId);
                deleteCalls++;
                clientPresent = false;
            }
        }

        private final class Access extends ClientAccessPort {
            @Override public void ensureAuthorities() { called("ensureAuthorities"); }
            @Override public void ensureUnregistered(long clientId) { called("ensureUnregistered:" + clientId); }
        }

        private void called(String call) {
            calls.add(call);
            RuntimeException failure = failures.remove(call);
            if (failure != null) throw failure;
        }
    }
}
