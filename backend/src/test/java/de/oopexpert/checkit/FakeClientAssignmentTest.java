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
    void associateStateIsNormalizedListedSeparatelyFromManagersAndReset() {
        FakeClientAssignment fake = new FakeClientAssignment();
        fake.setAssociates(12, List.of(" Anna ", "BOB"));
        fake.setManagers(12, List.of("manager", "anna"));
        fake.setAssociates(13, List.of("security_admin", "service_account", "member"));
        fake.setAdministrators(Set.of("security_admin"));
        fake.setTechnicalUsernames(List.of("service_account"));

        assertEquals(List.of("bob"), fake.associates(12));
        assertEquals(List.of("anna", "bob", "manager"), fake.viewRightHolders(12));
        assertEquals(List.of("member"), fake.associates(13));
        assertEquals(AssignmentChange.CHANGED, fake.assignAssociate(12, " Carol "));
        assertEquals(AssignmentChange.UNCHANGED, fake.assignAssociate(12, "CAROL"));
        assertEquals(List.of("bob", "carol"), fake.associates(12));

        fake.reset();
        assertTrue(fake.associates(12).isEmpty());
        assertTrue(fake.viewRightHolders(12).isEmpty());
    }

    @Test
    void inspectorAssignmentIsIdempotentAndCanFail() {
        FakeClientAssignment fake = new FakeClientAssignment();
        fake.setManagers(12, List.of("manager", "other_manager"));
        fake.setInspectRightHolders(12, List.of("existing"));
        fake.setAssociates(12, List.of("anna", "existing"));
        fake.setExplicitInspectors(12, List.of("existing"));

        assertEquals(AssignmentChange.CHANGED, fake.assignInspector(12, " Anna "));
        assertEquals(AssignmentChange.UNCHANGED, fake.assignInspector(12, "ANNA"));
        assertEquals(AssignmentChange.UNCHANGED, fake.assignInspector(12, "existing"));
        assertEquals("INSPECTOR_VIA_MANAGER", assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                () -> fake.assignInspector(12, "manager")).code());
        assertEquals("ASSOCIATE_REQUIRED", assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                () -> fake.assignInspector(12, "outsider")).code());
        assertEquals("INSPECTOR_VIA_MANAGER", assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                () -> fake.assignInspector(12, "other_manager")).code());
        assertEquals(AssignmentChange.UNCHANGED, fake.assignInspector(12, "anna"));
        assertEquals(AssignmentChange.CHANGED, fake.revokeInspector(12, "anna"));
        assertTrue(fake.inspectRightHolders(12).contains("manager"));
        assertFalse(fake.inspectors(12).contains("anna"));
        assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                () -> fake.revokeInspector(12, "other_manager"));
        assertTrue(fake.listUsernames().isEmpty());
        assertTrue(fake.associates(12).contains("anna"), "Pruefer-Entzug laesst Zugehoerigkeit bestehen");

        fake.setAssignmentFailure(true);
        assertThrows(de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException.class,
                () -> fake.assignInspector(12, "anna"));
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
