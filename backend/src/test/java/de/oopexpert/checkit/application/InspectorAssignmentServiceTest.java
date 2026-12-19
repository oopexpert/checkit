package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AssignmentLogPort;
import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAssignmentPort;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.assignment.AssignmentChange;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class InspectorAssignmentServiceTest {
    private final List<String> operations = new ArrayList<>();
    private final List<AssignmentLogEntry> entries = new ArrayList<>();
    private final FakeAssignments assignments = new FakeAssignments();
    private InspectorAssignmentService service;

    @BeforeEach void setUp() {
        operations.clear(); entries.clear(); assignments.managers = List.of("manager", "manager_b");
        assignments.holders = List.of("anna", "manager", "manager_b"); assignments.explicit = List.of("anna", "manager_b");
        assignments.failure = null; assignments.unchanged = false;
        assignments.associates = List.of("anna", "bob", "manager_b");
        assignments.assigned = List.of("anna", "manager_b");
        service = new InspectorAssignmentService(assignments,
                new AuthenticationPort() {
                    @Override public AuthenticatedUser currentUser() {
                        return new AuthenticatedUser("manager", false, false, false);
                    }
                }, new AssignmentLogService(new AssignmentLogPort() {
                    @Override public void insert(AssignmentLogEntry entry) { entries.add(entry); }
                }));
    }

    @Test void nonAssociateIsRejectedWithIdenticalOutcomeForUnknownAndForeignUsers() {
        var empty = assertThrows(ValidationException.class, () -> service.assign(ref(), " "));
        assertEquals("USERNAME_REQUIRED", empty.fieldErrors().getFirst().code());
        assertTrue(operations.isEmpty());
        for (String name : List.of("missing", "foreign")) {
            FieldConflictException failure = assertThrows(FieldConflictException.class, () -> service.assign(ref(), name));
            assertEquals("ASSOCIATE_REQUIRED", failure.code());
            assertEquals(List.of(new de.oopexpert.checkit.domain.shared.FieldError("username", "ASSOCIATE_REQUIRED")),
                    failure.fieldErrors());
            assertEquals(AssignmentLogEntry.Outcome.DENIED, entries.getLast().outcome());
            assertEquals("ASSOCIATE_REQUIRED", entries.getLast().reason());
        }
        assertEquals(2, entries.size());
    }

    @Test void assignsSortsListsAndReturnsAssociateCandidatesWithoutManager() {
        assertEquals(List.of(new InspectorAssignmentService.InspectorView("anna", de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR, false),
                new InspectorAssignmentService.InspectorView("manager", de.oopexpert.checkit.domain.client.ClientRole.MANAGER, true),
                new InspectorAssignmentService.InspectorView("manager_b", de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR, true)),
                service.list(ref()));
        assertEquals(List.of("bob"), service.candidates(ref()));
        assertTrue(operations.contains("associates"));
        assertTrue(!operations.contains("listUsernames"));
        service.assign(ref(), " BOB ");
        assertEquals(AssignmentLogEntry.Outcome.SUCCESS, entries.getFirst().outcome());
        assertEquals(AssignmentLogEntry.Role.INSPECTOR, entries.getFirst().role());
        assertEquals("manager", entries.getFirst().actorUsername());
        assertEquals(AssignmentLogEntry.Action.ASSIGN, entries.getFirst().action());
        assertEquals("bob", entries.getFirst().targetUsername());
        assertEquals(42, entries.getFirst().clientId());
    }

    @Test void nonAssociateDuplicateAndAssignmentFailureHaveStableOutcomes() {
        for (String user : List.of("missing", "foreign")) {
            var unknown = assertThrows(FieldConflictException.class, () -> service.assign(ref(), user));
            assertEquals("ASSOCIATE_REQUIRED", unknown.code());
        }
        assignments.unchanged = true;
        assertEquals("ASSIGNMENT_ALREADY_EXISTS", assertThrows(FieldConflictException.class,
                () -> service.assign(ref(), "anna")).code());
        assertEquals(2, entries.size(), "Nicht-Zugehoerige werden protokolliert, Duplikat nicht");

        assignments.unchanged = false;
        assignments.failure = new AccessDeniedException();
        assertThrows(AccessDeniedException.class, () -> service.assign(ref(), "anna"));
        assertEquals(AssignmentLogEntry.Outcome.DENIED, entries.getLast().outcome());
        assertEquals("FORBIDDEN", entries.getLast().reason());
    }

    @Test void managerIsDeniedAndRecorded() {
        FieldConflictException failure = assertThrows(FieldConflictException.class,
                () -> service.assign(ref(), "manager"));
        assertEquals("INSPECTOR_VIA_MANAGER", failure.code());
        assertEquals(List.of(new de.oopexpert.checkit.domain.shared.FieldError("username", "INSPECTOR_VIA_MANAGER")),
                failure.fieldErrors());
        assertEquals(AssignmentLogEntry.Outcome.DENIED, entries.getFirst().outcome());
        assertEquals("INSPECTOR_VIA_MANAGER", entries.getFirst().reason());
    }

    @Test void recordsSuccessAndFailedAssignmentWithoutProtocolForRequiredField() {
        service.assign(ref(), "bob");
        assertEquals(AssignmentLogEntry.Outcome.SUCCESS, entries.getFirst().outcome());
        entries.clear();
        assignments.failure = new IllegalStateException("injected failure");
        assertThrows(IllegalStateException.class, () -> service.assign(ref(), "anna"));
        assertEquals(AssignmentLogEntry.Outcome.FAILED, entries.getFirst().outcome());
        entries.clear();
        assertThrows(ValidationException.class, () -> service.assign(ref(), " "));
        assertTrue(entries.isEmpty());
    }

    @Test void revokesOnlyAfterManagerCheckAndRecordsOutcomeExceptNotFound() {
        assignments.holders = List.of("anna", "manager"); assignments.explicit = List.of("anna");
        assignments.revokeResult = AssignmentChange.CHANGED;
        service.revokeInspector(ref(), " ANNA ");
        assertEquals(List.of("revokeInspector"), operations);
        assertEquals(AssignmentLogEntry.Action.REVOKE, entries.getFirst().action());
        assertEquals(AssignmentLogEntry.Outcome.SUCCESS, entries.getFirst().outcome());
        assertEquals(AssignmentLogEntry.Role.INSPECTOR, entries.getFirst().role());

        entries.clear(); operations.clear();
        assignments.revokeResult = AssignmentChange.CHANGED;
        service.revokeInspector(ref(), "MANAGER_B");
        assertEquals(AssignmentLogEntry.Outcome.SUCCESS, entries.getLast().outcome());
        entries.clear();
        assignments.revokeConflict = true;
        assertEquals("INSPECTOR_VIA_MANAGER", assertThrows(FieldConflictException.class,
                () -> service.revokeInspector(ref(), "MANAGER")).code());
        assertEquals(AssignmentLogEntry.Outcome.DENIED, entries.getFirst().outcome());
        assertEquals(AssignmentLogEntry.Action.REVOKE, entries.getFirst().action());

        entries.clear(); assignments.revokeConflict = false; assignments.revokeResult = AssignmentChange.UNCHANGED;
        assertEquals("ASSIGNMENT_NOT_FOUND", assertThrows(de.oopexpert.checkit.domain.shared.NotFoundException.class,
                () -> service.revokeInspector(ref(), "bob")).code());
        assertTrue(entries.isEmpty());

        assignments.failure = new IllegalStateException("test");
        assertThrows(IllegalStateException.class, () -> service.revokeInspector(ref(), "anna"));
        assertEquals(AssignmentLogEntry.Outcome.FAILED, entries.getFirst().outcome());
        assertEquals(AssignmentLogEntry.Action.REVOKE, entries.getFirst().action());
    }

    private static ClientRef ref() { return new ClientRef(42, "Acme", de.oopexpert.checkit.domain.client.ClientRole.MANAGER); }

    private final class FakeAssignments extends ClientAssignmentPort {
        private List<String> managers = List.of();
        private List<String> holders = List.of();
        private List<String> explicit = List.of();
        private List<String> associates = List.of();
        private List<String> assigned = List.of();
        private boolean unchanged;
        private boolean revokeConflict;
        private AssignmentChange revokeResult = AssignmentChange.UNCHANGED;
        private RuntimeException failure;
        @Override public List<String> managers(long id) { operations.add("managers"); return managers; }
        @Override public List<String> associates(long id) { operations.add("associates"); return associates; }
        @Override public List<String> inspectRightHolders(long id) { operations.add("holders"); return holders; }
        @Override public List<String> inspectors(long id) { operations.add("inspectors"); return assigned; }
        @Override public AssignmentChange assignInspector(long id, String username) {
            if (failure != null) throw failure;
            operations.add("assignInspector");
            if (managers.contains(username)) throw new FieldConflictException("INSPECTOR_VIA_MANAGER",
                    List.of(new de.oopexpert.checkit.domain.shared.FieldError("username", "INSPECTOR_VIA_MANAGER")));
            if (!associates.contains(username)) throw new FieldConflictException("ASSOCIATE_REQUIRED",
                    List.of(new de.oopexpert.checkit.domain.shared.FieldError("username", "ASSOCIATE_REQUIRED")));
            if (unchanged || assigned.contains(username)) return AssignmentChange.UNCHANGED;
            assigned = java.util.stream.Stream.concat(assigned.stream(), java.util.stream.Stream.of(username)).toList();
            return AssignmentChange.CHANGED;
        }
        @Override public AssignmentChange revokeInspector(long id, String username) {
            operations.add("revokeInspector");
            if (revokeConflict) throw new FieldConflictException("INSPECTOR_VIA_MANAGER", List.of());
            if (failure != null) throw failure;
            return revokeResult;
        }
    }
}
