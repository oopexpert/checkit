package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AssignmentLogPort;
import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientAssignmentPort;
import de.oopexpert.checkit.domain.assignment.AssignmentChange;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry;
import de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AssociateAssignmentServiceTest {
    private final List<String> operations = new ArrayList<>();
    private final List<AssignmentLogEntry> entries = new ArrayList<>();
    private final Assignments assignments = new Assignments();
    private boolean failAuthorities;

    @BeforeEach
    void reset() {
        operations.clear();
        entries.clear();
        assignments.users = List.of("anna", "bob", "charlie", "manager", "existing", "service_account", "security_admin");
        assignments.managers = new LinkedHashSet<>(Set.of("manager"));
        assignments.associates = new LinkedHashSet<>(Set.of("existing"));
        assignments.admins = Set.of("security_admin");
        assignments.technical = Set.of("service_account");
        assignments.change = AssignmentChange.CHANGED;
        failAuthorities = false;
    }

    @Test
    void emptyUnknownAndAlreadyAssignedAreNotRecorded() {
        var empty = assertThrows(ValidationException.class, () -> service().assign(ref(), "  "));
        assertEquals("USERNAME_REQUIRED", empty.fieldErrors().getFirst().code());
        assertTrue(operations.isEmpty());

        var unknown = assertThrows(ValidationException.class, () -> service().assign(ref(), "missing"));
        assertEquals("USERNAME_UNKNOWN", unknown.fieldErrors().getFirst().code());
        assertEquals(List.of("ensureAuthorities", "ensureRegistered", "exists:missing"), operations);
        assertTrue(entries.isEmpty());

        assignments.change = AssignmentChange.UNCHANGED;
        var duplicate = assertThrows(FieldConflictException.class, () -> service().assign(ref(), "existing"));
        assertEquals("ASSIGNMENT_ALREADY_EXISTS", duplicate.code());
        assertTrue(entries.isEmpty());

        assignments.users = List.of("anna", "bob", "charlie", "manager", "existing", "service_account", "security_admin", "zeta", "alpha");
        assertEquals(List.of("alpha", "anna", "bob", "charlie", "zeta"), service().candidates(ref()));
    }

    @Test
    void administratorAndManagerAreDeniedAndRecorded() {
        var adminConflict = assertThrows(FieldConflictException.class,
                () -> service().assign(ref(), " SECURITY_ADMIN "));
        assertEquals("ADMINISTRATOR_CANNOT_ASSOCIATE", adminConflict.code());
        assertEquals("ADMINISTRATOR_CANNOT_ASSOCIATE", entries.getFirst().reason());
        assertEquals(AssignmentLogEntry.Outcome.DENIED, entries.getFirst().outcome());

        entries.clear();
        var managerConflict = assertThrows(FieldConflictException.class,
                () -> service().assign(ref(), "MANAGER"));
        assertEquals("ASSOCIATE_VIA_MANAGER", managerConflict.code());
        assertEquals("ASSOCIATE_VIA_MANAGER", entries.getFirst().reason());
        assertEquals(AssignmentLogEntry.Outcome.DENIED, entries.getFirst().outcome());
    }

    @Test
    void successNormalizesUsernameAndRecordsAssociateRole() {
        service().assign(ref(), " ANNA ");

        assertEquals(List.of("ensureAuthorities", "ensureRegistered", "exists:anna", "administrators",
                "managers:42", "usernames", "assignAssociate:anna"), operations);
        assertEquals(AssignmentLogEntry.Outcome.SUCCESS, entries.getFirst().outcome());
        assertEquals(AssignmentLogEntry.Role.ASSOCIATE, entries.getFirst().role());
        assertEquals("anna", entries.getFirst().targetUsername());
    }

    @Test
    void candidatesExcludeManagersAssociatesTechnicalAndAdministratorsAndSort() {
        assignments.users = List.of("Zebra", "Ähre", "Apfel", "manager", "existing", "security_admin", "service_account");

        assertEquals(List.of("Ähre", "Apfel", "Zebra"), service().candidates(ref()));
    }

    @Test
    void listUsesGermanOrderAndManagerCheckPrecedesGrant() {
        assignments.associates = new LinkedHashSet<>(List.of("Zebra", "Ähre", "anna"));
        assertEquals(List.of("Ähre", "anna", "Zebra"), service().list(ref()));

        assertThrows(FieldConflictException.class, () -> service().assign(ref(), "manager"));
        assertTrue(!operations.contains("assignAssociate:manager"), "Manager-Pruefung muss vor der Vergabe greifen");
    }

    @Test
    void technicalAccountIsUnknownAndRightsSetupFailureIsRecordedBeforeAssignment() {
        var technical = assertThrows(ValidationException.class,
                () -> service().assign(ref(), "service_account"));
        assertEquals("USERNAME_UNKNOWN", technical.fieldErrors().getFirst().code());
        assertTrue(entries.isEmpty());

        operations.clear();
        failAuthorities = true;
        assertThrows(RightsSetupUnavailableException.class, () -> service().assign(ref(), "anna"));
        assertEquals(List.of("ensureAuthorities"), operations);
        assertEquals(AssignmentLogEntry.Outcome.FAILED, entries.getFirst().outcome());
        assertEquals("RIGHTS_SETUP_UNAVAILABLE", entries.getFirst().reason());
    }

    @Test
    void userDeletedBetweenLookupAndGrantBecomesUnknownWithoutProtocol() {
        assignments.assignmentFailure = new de.oopexpert.checkit.domain.shared.NotFoundException("USER_NOT_FOUND");
        var failure = assertThrows(ValidationException.class, () -> service().assign(ref(), "anna"));
        assertEquals("USERNAME_UNKNOWN", failure.fieldErrors().getFirst().code());
        assertTrue(entries.isEmpty());
    }

    @Test
    void adapterManagerConflictIsRecordedAsDeniedAndRethrown() {
        assignments.assignmentFailure = new FieldConflictException("ASSOCIATE_VIA_MANAGER",
                List.of(new de.oopexpert.checkit.domain.shared.FieldError("username", "ASSOCIATE_VIA_MANAGER")));
        FieldConflictException failure = assertThrows(FieldConflictException.class,
                () -> service().assign(ref(), "anna"));
        assertEquals("ASSOCIATE_VIA_MANAGER", failure.code());
        assertEquals(AssignmentLogEntry.Outcome.DENIED, entries.getFirst().outcome());
        assertEquals("ASSOCIATE_VIA_MANAGER", entries.getFirst().reason());
    }

    private AssociateAssignmentService service() {
        ClientAccessPort access = new ClientAccessPort() {
            @Override public void ensureAuthorities() {
                operations.add("ensureAuthorities");
                if (failAuthorities) throw new RightsSetupUnavailableException(new IllegalStateException());
            }
            @Override public void ensureRegistered(long id) { operations.add("ensureRegistered"); }
        };
        AuthenticationPort authentication = new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() {
                return new AuthenticatedUser("security_admin", false, true, true);
            }
        };
        AssignmentLogService logs = new AssignmentLogService(new AssignmentLogPort() {
            @Override public void insert(AssignmentLogEntry entry) { entries.add(entry); }
        });
        return new AssociateAssignmentService(assignments, access, authentication, logs);
    }

    private static ClientRef ref() {
        return new ClientRef(42, "Acme", de.oopexpert.checkit.domain.client.ClientRole.MANAGER);
    }

    private final class Assignments extends ClientAssignmentPort {
        private List<String> users;
        private Set<String> managers;
        private Set<String> associates;
        private Set<String> admins;
        private Set<String> technical;
        private AssignmentChange change;
        private RuntimeException assignmentFailure;

        @Override public boolean userExists(String username) {
            operations.add("exists:" + username);
            return users.contains(username) || technical.contains(username) || admins.contains(username);
        }
        @Override public List<String> listUsernames() {
            operations.add("usernames");
            return users.stream().filter(name -> !technical.contains(name) && !admins.contains(name)).toList();
        }
        @Override public Set<String> administrators() {
            operations.add("administrators");
            return admins;
        }
        @Override public List<String> managers(long id) {
            operations.add("managers:" + id);
            return List.copyOf(managers);
        }
        @Override public List<String> associates(long id) { return List.copyOf(associates); }
        @Override public AssignmentChange assignAssociate(long id, String username) {
            operations.add("assignAssociate:" + username);
            if (assignmentFailure != null) throw assignmentFailure;
            return change;
        }
    }
}
