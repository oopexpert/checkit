package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthorityRefPort;
import de.oopexpert.security.domain.model.ids.SecuredObjectId;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

abstract class LibraryClientAssignmentContractTest extends LibraryClientAssignmentFixture {

    @Test
    void administratorQueriesHideTechnicalAccountAndDetectAdministrators() {
        admin(() -> {
            assertEquals(Set.of(ADMIN), assignments.administrators());
            assertTrue(assignments.userExists(ADMIN));
            assertFalse(assignments.listUsernames().contains(ADMIN));
            assertTrue(assignments.listUsernames().contains("manager_a"));
        });
    }

    @Test
    void managerReadsOwnClientRightsAndReaderPlausibility() {
        admin(() -> grant("manager_a", roleAuthority(READER_REFERENCE), currentLibrarySecurity().rootTarget()));
        as("manager_a", () -> {
            assertTrue(assignments.listUsernames().containsAll(List.of("manager_b", "inspector")));
            assertTrue(assignments.listUsernames().contains("manager_a"));
            assertTrue(assignments.userExists("manager_b"));
            assertFalse(assignments.userExists(ADMIN));
            assertEquals(List.of("manager_a"), assignments.managers(1));
            assertEquals(Set.of("manager_a", "inspector"), Set.copyOf(assignments.inspectRightHolders(1)));
            return null;
        });
        as("manager_b", () -> {
            assertThrows(de.oopexpert.checkit.domain.UserSelectionUnavailableException.class,
                    assignments::listUsernames);
            assertThrows(de.oopexpert.checkit.domain.UserSelectionUnavailableException.class,
                    () -> assignments.userExists("manager_a"));
            assertThrows(de.oopexpert.checkit.domain.UserSelectionUnavailableException.class,
                    () -> assignments.assignInspector(2, "inspector"));
            assertEquals(List.of("manager_b"), assignments.managers(2));
            return null;
        });
    }

    @Test
    void unknownUsernameDoesNotExist() {
        admin(() -> assertFalse(assignments.userExists("unknown_user")));
    }

    @Test
    void duplicateGrantIsIdempotent() {
        admin(() -> {
            createTestUser("target_duplicate");
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.CHANGED, assignments.assignManager(1, "target_duplicate"));
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.UNCHANGED, assignments.assignManager(1, "TARGET_DUPLICATE"));
            assertEquals(1, assignments.managers(1).stream().filter("target_duplicate"::equals).count());
        });
    }

    @Test
    void readerRoleCountAcrossClientsIsReconciled() {
        admin(() -> {
            createTestUser("target_count");
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.CHANGED, assignments.assignManager(1, "target_count"));
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.CHANGED, assignments.assignManager(2, "target_count"));
            assertTrue(readerPermissionExists("target_count"));
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.CHANGED, assignments.revokeManager(1, "target_count"));
            assertTrue(readerPermissionExists("target_count"));
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.CHANGED, assignments.revokeManager(2, "target_count"));
            assertFalse(readerPermissionExists("target_count"));
        });
    }

    @Test
    void partialReaderGrantAndRevokeFailuresAreHealedByRetry() {
        admin(() -> {
            createTestUser("target_partial");
            failNextAssignmentStep("assign_reader_before_reader_grant");
            assertThrows(de.oopexpert.checkit.domain.AssignmentIncompleteException.class,
                    () -> assignments.assignManager(1, "target_partial"));
            assertTrue(assignments.managers(1).contains("target_partial"));
            assertFalse(readerPermissionExists("target_partial"));
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.CHANGED, assignments.assignManager(1, "target_partial"));
            assertTrue(readerPermissionExists("target_partial"));

            failNextAssignmentStep("revoke_reader_before_reader_revoke");
            assertThrows(de.oopexpert.checkit.domain.AssignmentIncompleteException.class,
                    () -> assignments.revokeManager(1, "target_partial"));
            assertFalse(assignments.managers(1).contains("target_partial"));
            assertTrue(readerPermissionExists("target_partial"));
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.CHANGED, assignments.revokeManager(1, "target_partial"));
            assertFalse(readerPermissionExists("target_partial"));
        });
    }

    @Test
    void managerAssignsInspectorWithinCeilingAndCannotAssignManagerOrActOnForeignClient() {
        admin(() -> createTestUser("target_inspector"));
        admin(() -> createTestUser("target_ceiling"));
        admin(() -> grant("manager_a", roleAuthority(READER_REFERENCE), currentLibrarySecurity().rootTarget()));
        admin(() -> grant("manager_b", roleAuthority("ROLE_MANAGER"), new SecuredObjectId(1, CLIENT_TYPE)));
        de.oopexpert.security.domain.model.ids.SubjectId[] targetSubject = new de.oopexpert.security.domain.model.ids.SubjectId[1];
        de.oopexpert.security.domain.model.ids.SubjectId[] ceilingSubject = new de.oopexpert.security.domain.model.ids.SubjectId[1];
        admin(() -> targetSubject[0] = currentSecurity().getUsers().stream()
                .filter(candidate -> candidate.name().equals("target_inspector")).findFirst().orElseThrow().subjectId());
        admin(() -> ceilingSubject[0] = currentSecurity().getUsers().stream()
                .filter(candidate -> candidate.name().equals("target_ceiling")).findFirst().orElseThrow().subjectId());

        as("manager_a", () -> {
            assertTrue(assignments.listUsernames().contains("target_inspector"));
            assertTrue(assignments.listUsernames().contains("manager_a"));
            assertFalse(assignments.listUsernames().contains(ADMIN));
            assertThrows(de.oopexpert.checkit.domain.AccessDeniedException.class,
                    () -> assignments.assignInspector(2, "target_inspector"));
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.CHANGED,
                    assignments.assignInspector(1, "target_inspector"));
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.UNCHANGED,
                    assignments.assignInspector(1, "TARGET_INSPECTOR"));
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.CHANGED,
                    assignments.assignInspector(1, "manager_a"));
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.CHANGED,
                    assignments.assignInspector(1, "manager_b"));
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.UNCHANGED,
                    assignments.assignInspector(1, "MANAGER_A"));
            assertEquals(Set.of("inspector", "manager_a", "manager_b", "target_inspector"),
                    Set.copyOf(assignments.inspectors(1)));
            assertEquals(de.oopexpert.checkit.domain.AssignmentChange.CHANGED,
                    assignments.revokeInspector(1, "manager_a"));
            assertTrue(assignments.managers(1).contains("manager_a"));
            assertTrue(assignments.inspectRightHolders(1).contains("manager_a"));
            assertFalse(assignments.inspectors(1).contains("manager_a"));
            assertThrows(de.oopexpert.checkit.domain.FieldConflictException.class,
                    () -> assignments.revokeInspector(1, "manager_a"));

            assertTrue(currentSecurity().getPermission(targetSubject[0], roleAuthority("ROLE_INSPECTOR"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isPresent());
            assertTrue(currentSecurity().getPermission(targetSubject[0], roleAuthority("ROLE_MANAGER"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isEmpty());

            AuthorityRefPort managerRoleAsInspector = new AuthorityRefPort() {
                @Override public java.util.Map<String, de.oopexpert.checkit.domain.AuthorityReference> findAll() {
                    return java.util.Map.of("ROLE_INSPECTOR", new de.oopexpert.checkit.domain.AuthorityReference(
                            "ROLE", roleAuthority("ROLE_MANAGER").value()));
                }
                @Override public void complete(java.util.Map<String, de.oopexpert.checkit.domain.AuthorityReference> values) { }
            };
            LibraryClientAssignment adapterAttemptingManager = new LibraryClientAssignment(
                    currentLibrarySecurity(), managerRoleAsInspector, new SecurityExceptionTranslator());
            assertThrows(de.oopexpert.checkit.domain.AccessDeniedException.class,
                    () -> adapterAttemptingManager.assignInspector(1, "target_ceiling"));

            return null;
        });

        admin(() -> {
            assertTrue(currentSecurity().getPermission(ceilingSubject[0], roleAuthority("ROLE_MANAGER"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isEmpty());
            assertTrue(currentSecurity().getPermission(targetSubject[0], roleAuthority("ROLE_MANAGER"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isEmpty());
            assertTrue(currentSecurity().getPermission(targetSubject[0], roleAuthority("ROLE_INSPECTOR"),
                    new SecuredObjectId(2, CLIENT_TYPE)).isEmpty());
            var managerA = currentSecurity().getUsers().stream().filter(user -> user.name().equals("manager_a")).findFirst().orElseThrow();
            var managerB = currentSecurity().getUsers().stream().filter(user -> user.name().equals("manager_b")).findFirst().orElseThrow();
            assertTrue(currentSecurity().getPermission(managerA.subjectId(), roleAuthority("ROLE_MANAGER"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isPresent());
            assertTrue(currentSecurity().getPermission(managerA.subjectId(), roleAuthority("ROLE_INSPECTOR"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isEmpty());
            assertTrue(currentSecurity().getPermission(managerB.subjectId(), roleAuthority("ROLE_INSPECTOR"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isPresent());
        });
    }

}
