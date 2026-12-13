package de.oopexpert.checkit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.domain.assignment.UserSelectionUnavailableException;
import de.oopexpert.checkit.domain.assignment.AssignmentChange;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class FakeClientAssignmentTest {
    @Test
    void normalizesVisibleAndTechnicalAccountsAndCanSimulateMissingReader() {
        FakeClientAssignment fake = new FakeClientAssignment();
        fake.setUsernames(List.of(" Anna ", "BOB"));
        fake.setTechnicalUsernames(List.of("BatchUser"));
        fake.setAdministrators(Set.of("SECURITY_ADMIN"));

        assertEquals(List.of("anna", "bob"), fake.listUsernames());
        assertFalse(fake.listUsernames().contains("batchuser"));
        assertTrue(fake.userExists("ANNA"));
        assertTrue(fake.userExists("batchuser"));
        assertTrue(fake.userExists("security_admin"));
        assertFalse(fake.userExists("missing"));

        fake.setUserSelectionAvailable(false);
        assertThrows(UserSelectionUnavailableException.class, fake::listUsernames);
    }

    @Test
    void managerAssignmentsAreIdempotentAndReconciliationAcceptsEmptyBatch() {
        FakeClientAssignment fake = new FakeClientAssignment();
        assertEquals(AssignmentChange.CHANGED, fake.assignManager(12, " Anna "));
        assertEquals(AssignmentChange.UNCHANGED, fake.assignManager(12, "ANNA"));
        assertEquals(List.of("anna"), fake.managers(12));
        assertEquals(AssignmentChange.CHANGED, fake.revokeManager(12, "anna"));
        assertEquals(AssignmentChange.UNCHANGED, fake.revokeManager(12, "anna"));
        fake.reconcileReaders(List.of());
    }

    @Test
    void inspectorAssignmentIsIdempotentAndCanFail() {
        FakeClientAssignment fake = new FakeClientAssignment();
        fake.setManagers(12, List.of("manager", "other_manager"));
        fake.setInspectRightHolders(12, List.of("existing", "manager", "other_manager"));
        fake.setExplicitInspectors(12, List.of("existing"));

        assertEquals(AssignmentChange.CHANGED, fake.assignInspector(12, " Anna "));
        assertEquals(AssignmentChange.UNCHANGED, fake.assignInspector(12, "ANNA"));
        assertEquals(AssignmentChange.UNCHANGED, fake.assignInspector(12, "existing"));
        assertEquals(AssignmentChange.CHANGED, fake.assignInspector(12, "manager"));
        assertEquals(AssignmentChange.CHANGED, fake.revokeInspector(12, "manager"));
        assertTrue(fake.inspectRightHolders(12).contains("manager"));
        assertFalse(fake.inspectors(12).contains("manager"));
        assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                () -> fake.revokeInspector(12, "manager"));
        assertTrue(fake.listUsernames().isEmpty());
        assertTrue(fake.inspectRightHolders(12).contains("anna"));

        fake.setAssignmentFailure(true);
        assertThrows(de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException.class,
                () -> fake.assignInspector(12, "bob"));
    }

    @Test
    void releasingReadersCountsOnlyOtherManagerMandatesAndRecordsFailures() {
        FakeClientAssignment fake = new FakeClientAssignment();
        fake.setManagers(1, List.of("anna", "bob"));
        fake.setManagers(2, List.of("bob"));
        fake.setReader("anna", true);
        fake.setReader("bob", true);

        fake.releaseReaders(1, List.of("anna", "bob"));
        assertFalse(fake.hasReader("anna"));
        assertTrue(fake.hasReader("bob"));
        assertEquals(List.of("releaseReaders:1"), fake.calls());

        fake.failNext("releaseReaders:1", new IllegalStateException("injected"));
        assertThrows(IllegalStateException.class, () -> fake.releaseReaders(1, List.of("anna")));
        assertEquals(List.of("releaseReaders:1", "releaseReaders:1"), fake.calls());
    }
}
