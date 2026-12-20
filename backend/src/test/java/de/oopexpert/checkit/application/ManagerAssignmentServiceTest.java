package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AssignmentLogPort;
import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientAssignmentPort;
import de.oopexpert.checkit.domain.assignment.AssignmentChange;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ManagerAssignmentServiceTest {
    private final List<String> operations = new ArrayList<>();
    private final List<AssignmentLogEntry> entries = new ArrayList<>();
    private final FakeAssignments assignments = new FakeAssignments();
    private boolean failAuthorities;
    private boolean unchangedAssignment;
    private boolean unchangedRevoke;
    private RuntimeException assignmentFailure;

    @BeforeEach
    void clear() {
        operations.clear();
        entries.clear();
        assignments.managers.clear();
        assignments.associates.clear();
        assignments.inspectors.clear();
        assignments.users = List.of("anna", "bob", "charlie");
        assignments.admins = Set.of("security_admin");
        assignments.technical = Set.of("service_account");
        failAuthorities = false;
        unchangedAssignment = false;
        unchangedRevoke = false;
        assignmentFailure = null;
    }

    @Test
    void rejectsEmptyUsernameBeforeSecurityOperations() {
        var failure = assertThrows(ValidationException.class, () -> service().assign(ref(), "  "));
        assertEquals("USERNAME_REQUIRED", failure.fieldErrors().getFirst().code());
        assertTrue(operations.isEmpty());
        assertTrue(entries.isEmpty());
    }

    @Test
    void administratorIsDeniedAndRecordedWithoutFailedEntry() {
        var failure = assertThrows(FieldConflictException.class, () -> service().assign(ref(), " SECURITY_ADMIN "));
        assertEquals("ADMINISTRATOR_CANNOT_MANAGE", failure.code());
        assertEquals(List.of("ensureAuthorities", "ensureRegistered", "exists:security_admin", "administrators"),
                operations);
        assertEquals(List.of(AssignmentLogEntry.Outcome.DENIED), entries.stream().map(AssignmentLogEntry::outcome).toList());
        assertEquals("ADMINISTRATOR_CANNOT_MANAGE", entries.getFirst().reason());
    }

    @Test
    void unknownTechnicalAndDuplicateNamesHaveExpectedFieldCodesWithoutProtocol() {
        for (String username : List.of("missing", "service_account")) {
            var failure = assertThrows(ValidationException.class, () -> service().assign(ref(), username));
            assertEquals("USERNAME_UNKNOWN", failure.fieldErrors().getFirst().code());
        }
        assertTrue(entries.isEmpty());

        assignments.managers.add("anna");
        var duplicate = assertThrows(FieldConflictException.class, () -> service().assign(ref(), "ANNA"));
        assertEquals("ASSIGNMENT_ALREADY_EXISTS", duplicate.code());
        assertTrue(entries.isEmpty());
    }

    @Test
    void rightsSetupPrecedesAssignmentAndFailureLogsFailed() {
        failAuthorities = true;
        var failure = assertThrows(RightsSetupUnavailableException.class, () -> service().assign(ref(), "anna"));
        assertEquals("RIGHTS_SETUP_UNAVAILABLE", entries.getFirst().reason());
        assertEquals(AssignmentLogEntry.Outcome.FAILED, entries.getFirst().outcome());
        assertEquals(List.of("ensureAuthorities"), operations);
        assertTrue(assignments.managers.isEmpty());
        assertTrue(failure.getMessage().contains("RIGHTS_SETUP_UNAVAILABLE"));
    }

    @Test
    void logsFixedInternalErrorForUnknownFailure() {
        assignmentFailure = new IllegalStateException("implementation-specific failure name");

        assertThrows(IllegalStateException.class, () -> service().assign(ref(), "anna"));

        assertEquals(AssignmentLogEntry.Outcome.FAILED, entries.getFirst().outcome());
        assertEquals("INTERNAL_ERROR", entries.getFirst().reason());
        assertTrue(entries.getFirst().reason().length() <= 64);
    }

    @Test
    void logsServiceUnavailableForSqlFailure() {
        assignmentFailure = new IllegalStateException("database", new java.sql.SQLException("offline"));

        assertThrows(IllegalStateException.class, () -> service().assign(ref(), "anna"));

        assertEquals(AssignmentLogEntry.Outcome.FAILED, entries.getFirst().outcome());
        assertEquals("SERVICE_UNAVAILABLE", entries.getFirst().reason());
    }

    @Test
    void logsLibraryAccessDeniedAsForbiddenDenial() {
        assignmentFailure = new de.oopexpert.checkit.domain.identity.AccessDeniedException();

        assertThrows(de.oopexpert.checkit.domain.identity.AccessDeniedException.class,
                () -> service().assign(ref(), "anna"));

        assertEquals(AssignmentLogEntry.Outcome.DENIED, entries.getFirst().outcome());
        assertEquals("FORBIDDEN", entries.getFirst().reason());
    }

    @Test
    void unchangedAssignmentConflictsWithoutProtocolEntry() {
        unchangedAssignment = true;
        var failure = assertThrows(FieldConflictException.class, () -> service().assign(ref(), "anna"));
        assertEquals("ASSIGNMENT_ALREADY_EXISTS", failure.code());
        assertTrue(entries.isEmpty());
    }

    @Test
    void recordsSuccessDeniedAndFailedWithoutOthers() {
        service().assign(ref(), " ANNA ");
        assertEquals("anna", entries.getFirst().targetUsername());
        assertEquals(AssignmentLogEntry.Outcome.SUCCESS, entries.getFirst().outcome());
        assertEquals("security_admin", entries.getFirst().actorUsername());
        assertEquals(7L, entries.getFirst().clientId());
        assertEquals("Acme", entries.getFirst().clientName());

        entries.clear();
        assignments.admins = Set.of("anna");
        assertThrows(FieldConflictException.class, () -> service().assign(ref(), "anna"));
        assertEquals(AssignmentLogEntry.Outcome.DENIED, entries.getFirst().outcome());

        entries.clear();
        failAuthorities = true;
        assertThrows(RightsSetupUnavailableException.class, () -> service().assign(ref(), "bob"));
        assertEquals(AssignmentLogEntry.Outcome.FAILED, entries.getFirst().outcome());
    }

    @Test
    void candidatesExcludeExistingManagersAndSortInGermanOrder() {
        assignments.managers.addAll(List.of("anna", "bob"));
        assertEquals(List.of("charlie"), service().candidates(ref()));
        assignments.managers.clear();
        assignments.users = List.of("Zebra", "Ähre", "Apfel");
        assertEquals(List.of("Ähre", "Apfel", "Zebra"), service().candidates(ref()));
    }

    @Test
    void promotionKeepsAccessAndIsOneStep() {
        assignments.associates.add("anna");
        assignments.inspectors.add("anna");

        service().assign(ref(), "anna");

        assertEquals(List.of("ensureAuthorities", "ensureRegistered", "exists:anna", "administrators", "assign"), operations);
        assertTrue(assignments.managers.contains("anna"));
        assertTrue(assignments.associates.contains("anna"));
        assertTrue(assignments.inspectors.contains("anna"));
    }

    @Test
    void revokeRemovesExplicitInspectorAndAssociationBeforeManager() {
        assignments.managers.add("anna");
        assignments.associates.add("anna");
        assignments.inspectors.add("anna");

        service().revokeManager(ref(), "anna");

        assertEquals(List.of("ensureAuthorities", "revokeInspector", "revokeAssociate", "revokeManager"), operations);
        assertTrue(assignments.managers.isEmpty());
        assertTrue(assignments.associates.isEmpty());
        assertTrue(assignments.inspectors.isEmpty());
    }

    @Test
    void partialFailureKeepsManagerAndRetryCompletes() {
        assignments.managers.add("anna");
        assignments.associates.add("anna");
        assignments.inspectors.add("anna");
        assignments.failAt = "revokeAssociate";

        assertThrows(IllegalStateException.class, () -> service().revokeManager(ref(), "anna"));
        assertTrue(assignments.managers.contains("anna"));
        assertFalse(assignments.inspectors.contains("anna"));
        assertTrue(assignments.associates.contains("anna"));

        operations.clear();
        service().revokeManager(ref(), "anna");
        assertEquals(List.of("ensureAuthorities", "revokeAssociate", "revokeManager"), operations);
        assertTrue(assignments.managers.isEmpty());
        assertTrue(assignments.associates.isEmpty());
    }

    @Test
    void revokeChecksRightsFirstLogsSuccessAndAllowsFinalManagerAndRetryAfterPartialFailure() {
        assignments.managers.add("anna");
        service().revokeManager(ref(), " ANNA ");
        assertEquals(List.of("ensureAuthorities", "revokeManager"), operations);
        assertTrue(assignments.managers.isEmpty());
        assertEquals(AssignmentLogEntry.Action.REVOKE, entries.getFirst().action());
        assertEquals(AssignmentLogEntry.Outcome.SUCCESS, entries.getFirst().outcome());

        entries.clear();
        operations.clear();
        failAuthorities = true;
        assertThrows(RightsSetupUnavailableException.class, () -> service().revokeManager(ref(), "anna"));
        assertEquals(List.of("ensureAuthorities"), operations);
        assertEquals(AssignmentLogEntry.Outcome.FAILED, entries.getFirst().outcome());
        assertEquals("RIGHTS_SETUP_UNAVAILABLE", entries.getFirst().reason());
        failAuthorities = false;
        operations.clear();
        entries.clear();
        unchangedRevoke = true;
        assertEquals("ASSIGNMENT_NOT_FOUND", assertThrows(de.oopexpert.checkit.domain.shared.NotFoundException.class,
                () -> service().revokeManager(ref(), "anna")).code());
        assertTrue(entries.isEmpty());

        unchangedRevoke = false;
        entries.clear();
        assignments.managers.add("anna");
        service().revokeManager(ref(), "anna");
        assertEquals(AssignmentLogEntry.Outcome.SUCCESS, entries.getFirst().outcome());
    }

    @Test
    void revokeAccessDeniedIsLoggedAsForbiddenDenial() {
        assignmentFailure = new de.oopexpert.checkit.domain.identity.AccessDeniedException();

        assertThrows(de.oopexpert.checkit.domain.identity.AccessDeniedException.class,
                () -> service().revokeManager(ref(), "anna"));

        assertEquals(List.of("ensureAuthorities", "revokeManager"), operations);
        assertEquals(AssignmentLogEntry.Action.REVOKE, entries.getFirst().action());
        assertEquals(AssignmentLogEntry.Outcome.DENIED, entries.getFirst().outcome());
        assertEquals("FORBIDDEN", entries.getFirst().reason());
    }

    private ManagerAssignmentService service() {
        ClientAccessPort access = new ClientAccessPort() {
            @Override public void ensureAuthorities() {
                operations.add("ensureAuthorities");
                if (failAuthorities) throw new RightsSetupUnavailableException(new IllegalStateException());
            }
            @Override public void ensureRegistered(long clientId) {
                operations.add("ensureRegistered");
            }
        };
        AuthenticationPort authentication = new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("security_admin", false, true, true); }
        };
        AssignmentLogService logs = new AssignmentLogService(new AssignmentLogPort() {
            @Override public void insert(AssignmentLogEntry entry) { entries.add(entry); }
        });
        return new ManagerAssignmentService(assignments, access, authentication, logs);
    }

    private static ClientRef ref() { return new ClientRef(7, "Acme", de.oopexpert.checkit.domain.client.ClientRole.MANAGER); }

    private final class FakeAssignments extends ClientAssignmentPort {
        private List<String> users = List.of();
        private Set<String> admins = Set.of();
        private Set<String> technical = Set.of();
        private final Set<String> managers = new LinkedHashSet<>();
        private final Set<String> associates = new LinkedHashSet<>();
        private final Set<String> inspectors = new LinkedHashSet<>();
        private String failAt;

        @Override public List<String> managers(long clientId) { return List.copyOf(managers); }
        @Override public List<String> listUsernames() { return users.stream().filter(name -> !technical.contains(name)).toList(); }
        @Override public boolean userExists(String username) {
            operations.add("exists:" + username);
            return users.contains(username) || technical.contains(username) || admins.contains(username);
        }
        @Override public Set<String> administrators() {
            operations.add("administrators");
            return admins;
        }
        @Override public AssignmentChange assignManager(long clientId, String username) {
            operations.add("assign");
            if (assignmentFailure != null) throw assignmentFailure;
            if (unchangedAssignment) return AssignmentChange.UNCHANGED;
            return managers.add(username) ? AssignmentChange.CHANGED : AssignmentChange.UNCHANGED;
        }
        @Override public AssignmentChange revokeManager(long clientId, String username) {
            if (inspectors.contains(username)) {
                step("revokeInspector");
                inspectors.remove(username);
            }
            if (associates.contains(username)) {
                step("revokeAssociate");
                associates.remove(username);
            }
            step("revokeManager");
            if (assignmentFailure != null) throw assignmentFailure;
            return unchangedRevoke ? AssignmentChange.UNCHANGED
                    : managers.remove(username) ? AssignmentChange.CHANGED : AssignmentChange.UNCHANGED;
        }
        private void step(String operation) {
            operations.add(operation);
            if (operation.equals(failAt)) {
                failAt = null;
                throw new IllegalStateException("injected " + operation);
            }
        }
    }
}
