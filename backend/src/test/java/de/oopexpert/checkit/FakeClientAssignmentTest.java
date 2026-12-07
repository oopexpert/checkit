package de.oopexpert.checkit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.domain.UserSelectionUnavailableException;
import de.oopexpert.checkit.domain.AssignmentChange;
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
}
