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
    void normalizesVisibleAndTechnicalAccounts() {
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
    void managerAssignmentsAreIdempotent() {
        FakeClientAssignment fake = new FakeClientAssignment();
        fake.setAssociates(12, List.of("anna"));
        fake.setExplicitInspectors(12, List.of("anna"));
        assertEquals(AssignmentChange.CHANGED, fake.assignManager(12, " Anna "));
        assertEquals(AssignmentChange.UNCHANGED, fake.assignManager(12, "ANNA"));
        assertFalse(fake.associates(12).contains("anna"), "Manager bleiben aus der Zugehörigenliste ausgeblendet");
        assertTrue(fake.inspectors(12).contains("anna"), "Beförderung lässt explizite Prüferrolle bestehen");
        assertEquals(List.of("anna"), fake.managers(12));
        assertEquals(AssignmentChange.CHANGED, fake.revokeManager(12, "anna"));
        assertFalse(fake.associates(12).contains("anna"));
        assertFalse(fake.inspectors(12).contains("anna"));
        assertEquals(AssignmentChange.UNCHANGED, fake.revokeManager(12, "anna"));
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

}
