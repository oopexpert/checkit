package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientAssignmentPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.domain.AccessDeniedException;
import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.checkit.domain.Client;
import de.oopexpert.checkit.domain.ClientContentCounts;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.ClientNotEmptyException;
import de.oopexpert.checkit.domain.NotFoundException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class ClientDeletionServiceTest {
    private static final long CLIENT_ID = 7;

    @Test
    void deletesEmptyClientReleasingReadersThenUnregisteringThenRow() {
        Harness harness = new Harness();
        harness.assignments.managers = List.of("anna");
        harness.assignments.otherMandateManagers = List.of();
        harness.assignments.readerUsers.add("anna");

        harness.service.delete("Acme");

        assertEquals(List.of("administrator", "find:acme", "count:7", "ensureAuthorities", "managers:7",
                "releaseReaders:7", "ensureUnregistered:7", "deleteWithSchema:7"), harness.calls);
        assertFalse(harness.repository.clientPresent);
        assertFalse(harness.assignments.readerUsers.contains("anna"));
    }

    @Test
    void remainingReleasesDoNotBlockAndAreRemovedWithClient() {
        Harness harness = new Harness();
        harness.assignments.managers = List.of("anna");
        harness.assignments.otherMandateManagers = List.of();
        harness.assignments.readerUsers.add("anna");
        harness.repository.releasesRemain = true;

        harness.service.delete("Acme");

        assertFalse(harness.repository.clientPresent);
        assertFalse(harness.repository.releasesRemain);
        assertEquals("deleteWithSchema:7", harness.calls.getLast());
    }

    @Test
    void nonEmptyBecauseOfProfilesIsRejectedBeforeAnyLibraryEffect() {
        Harness harness = new Harness();
        harness.repository.counts = new ClientContentCounts(0, 0, 0, 1);

        ClientNotEmptyException error = assertThrows(ClientNotEmptyException.class,
                () -> harness.service.delete("Acme"));

        assertEquals(new ClientContentCounts(0, 0, 0, 1), error.counts());
        assertEquals(List.of("administrator", "find:acme", "count:7"), harness.calls);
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
    void failureAtEachStepBeforeRowDeletionRestoresReadersAndKeepsClient() {
        for (String failingCall : List.of("ensureAuthorities", "managers:7", "releaseReaders:7", "ensureUnregistered:7")) {
            Harness harness = new Harness();
            harness.assignments.managers = List.of("anna");
            harness.assignments.readerUsers.add("anna");
            RuntimeException original = new IllegalStateException(failingCall);
            harness.failures.put(failingCall, original);

            assertSame(original, assertThrows(RuntimeException.class, () -> harness.service.delete("Acme")), failingCall);
            assertTrue(harness.repository.clientPresent, failingCall);
            assertTrue(harness.calls.contains("reconcileReaders"), failingCall);
            assertTrue(harness.assignments.readerUsers.contains("anna"), failingCall);

            harness.service.delete("Acme");
            assertFalse(harness.repository.clientPresent, failingCall);
        }

        Harness compensationFailure = new Harness();
        RuntimeException original = new IllegalStateException("release");
        RuntimeException compensation = new IllegalStateException("reconcile");
        compensationFailure.failures.put("releaseReaders:7", original);
        compensationFailure.failures.put("reconcileReaders", compensation);

        assertSame(original, assertThrows(RuntimeException.class,
                () -> compensationFailure.service.delete("Acme")));
        assertSame(compensation, original.getSuppressed()[0]);
        assertTrue(compensationFailure.repository.clientPresent);
    }

    @Test
    void rowDeletionFailureLeavesClientUnassignedAndRetryCompletes() {
        Harness harness = new Harness();
        harness.assignments.managers = List.of("anna");
        RuntimeException failure = new IllegalStateException("database");
        harness.failures.put("deleteWithSchema:7", failure);

        assertSame(failure, assertThrows(RuntimeException.class, () -> harness.service.delete("Acme")));
        assertTrue(harness.repository.clientPresent);
        assertTrue(harness.assignments.calls.contains("releaseReaders:7"));
        assertFalse(harness.assignments.calls.contains("reconcileReaders"));

        harness.service.delete("Acme");
        assertFalse(harness.repository.clientPresent);
        assertEquals(2, harness.assignments.calls.stream().filter("releaseReaders:7"::equals).count());
    }

    @Test
    void raceNotEmptyAfterUnregisterIsReportedWithoutCompensation() {
        Harness harness = new Harness();
        harness.assignments.managers = List.of("anna");
        harness.failures.put("deleteWithSchema:7", new ClientNotEmptyException(new ClientContentCounts(1, 0, 0, 0)));

        ClientNotEmptyException error = assertThrows(ClientNotEmptyException.class,
                () -> harness.service.delete("Acme"));

        assertEquals(new ClientContentCounts(1, 0, 0, 0), error.counts());
        assertTrue(harness.repository.clientPresent);
        assertTrue(harness.assignments.calls.contains("releaseReaders:7"));
        assertFalse(harness.assignments.calls.contains("reconcileReaders"));
    }

    @Test
    void managerWithAnotherMandateKeepsReaderRole() {
        Harness harness = new Harness();
        harness.assignments.managers = List.of("anna", "bob");
        harness.assignments.otherMandateManagers = List.of("bob");
        harness.assignments.readerUsers.addAll(List.of("anna", "bob"));

        harness.service.delete("Acme");

        assertFalse(harness.assignments.readerUsers.contains("anna"));
        assertTrue(harness.assignments.readerUsers.contains("bob"));
    }

    private static final class Harness {
        private final List<String> calls = new ArrayList<>();
        private final java.util.Map<String, RuntimeException> failures = new java.util.LinkedHashMap<>();
        private final Repository repository = new Repository();
        private final Access access = new Access();
        private final Assignments assignments = new Assignments();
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
            service = new ClientDeletionService(contexts, repository, access, assignments);
        }

        private void called(String call) {
            calls.add(call);
            RuntimeException failure = failures.remove(call);
            if (failure != null) throw failure;
        }

        private final class Repository extends ClientRepositoryPort {
            private boolean clientPresent = true;
            private ClientContentCounts counts = new ClientContentCounts(0, 0, 0, 0);
            private boolean releasesRemain;

            @Override public Optional<Client> findByNameKey(String key) {
                called("find:" + key);
                return clientPresent ? Optional.of(new Client(CLIENT_ID, ClientName.from("Acme"))) : Optional.empty();
            }

            @Override public ClientContentCounts countContent(long clientId) {
                called("count:" + clientId);
                return counts;
            }

            @Override public void deleteWithSchema(long clientId) {
                called("deleteWithSchema:" + clientId);
                if (!counts.isEmpty()) throw new ClientNotEmptyException(counts);
                clientPresent = false;
                releasesRemain = false;
            }
        }

        private final class Access extends ClientAccessPort {
            @Override public void ensureAuthorities() { called("ensureAuthorities"); }
            @Override public void ensureUnregistered(long clientId) { called("ensureUnregistered:" + clientId); }
        }

        private final class Assignments extends ClientAssignmentPort {
            private final List<String> calls = new ArrayList<>();
            private final java.util.Set<String> readerUsers = new java.util.LinkedHashSet<>();
            private List<String> managers = List.of();
            private List<String> otherMandateManagers = List.of();

            private void called(String call) {
                Harness.this.calls.add(call);
                calls.add(call);
                RuntimeException failure = failures.remove(call);
                if (failure != null) throw failure;
            }

            @Override public List<String> managers(long clientId) {
                called("managers:" + clientId);
                return managers;
            }

            @Override public void releaseReaders(long clientId, Collection<String> usernames) {
                called("releaseReaders:" + clientId);
                for (String username : usernames) {
                    if (!otherMandateManagers.contains(username)) readerUsers.remove(username);
                }
            }

            @Override public void reconcileReaders(Collection<String> usernames) {
                called("reconcileReaders");
                readerUsers.addAll(usernames);
            }
        }
    }
}
