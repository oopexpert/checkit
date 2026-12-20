package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthorityRefPort;
import de.oopexpert.security.domain.model.ids.AuthorityId;
import de.oopexpert.security.domain.model.ids.SecuredObjectId;
import de.oopexpert.security.domain.model.ids.SubjectId;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

abstract class LibraryClientAssignmentContractTest extends LibraryClientAssignmentFixture {

    /** User deletion must clear persisted client-role grants; fake users cannot prove the library's cascade behavior. */
    @Test
    void deletingUserRemovesClientRoleAssignments() {
        admin(() -> {
            createTestUser("delete_associate");
            currentSecurity().grantPermission(new de.oopexpert.security.ports.inbound.command.GrantPermissionCommand(
                    SubjectId.of(userId("delete_associate")), roleAuthority("ROLE_ASSOCIATE"),
                    new SecuredObjectId(1, CLIENT_TYPE)));
            currentSecurity().grantPermission(new de.oopexpert.security.ports.inbound.command.GrantPermissionCommand(
                    SubjectId.of(userId("delete_associate")), roleAuthority("ROLE_INSPECTOR"),
                    new SecuredObjectId(1, CLIENT_TYPE)));
            assertTrue(assignments.associates(1).contains("delete_associate"));
            assertTrue(assignments.inspectors(1).contains("delete_associate"));
            currentSecurity().deleteUser(userId("delete_associate"));
            assertFalse(assignments.associates(1).contains("delete_associate"));
            assertFalse(assignments.inspectors(1).contains("delete_associate"));

            createTestUser("delete_associate");
            assertFalse(assignments.associates(1).contains("delete_associate"));
            assertFalse(assignments.inspectors(1).contains("delete_associate"));
        });
    }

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
    void unknownUsernameDoesNotExist() {
        admin(() -> assertFalse(assignments.userExists("unknown_user")));
    }

    @Test
    void duplicateGrantIsIdempotent() {
        admin(() -> {
            createTestUser("target_duplicate");
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED, assignments.assignManager(1, "target_duplicate"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.UNCHANGED, assignments.assignManager(1, "TARGET_DUPLICATE"));
            assertEquals(1, assignments.managers(1).stream().filter("target_duplicate"::equals).count());
        });
    }

    @Test
    void associatesAreVisibleToAdministratorsButExcludeManagersAndSecurityAdmin() {
        admin(() -> {
            createTestUser("associate_contract");
            var securityAdministrator = currentSecurity().getUsers().stream()
                    .filter(user -> user.name().equals(ADMIN)).findFirst().orElseThrow().id();
            currentSecurity().grantPermission(new de.oopexpert.security.ports.inbound.command.GrantPermissionCommand(
                    SubjectId.of(securityAdministrator), roleAuthority("ROLE_ASSOCIATE"),
                    new SecuredObjectId(1, CLIENT_TYPE)));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.assignAssociate(1, "ASSOCIATE_CONTRACT"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.UNCHANGED,
                    assignments.assignAssociate(1, "associate_contract"));
            assertEquals(List.of("associate_contract", "inspector"), assignments.associates(1).stream().sorted().toList());
            assertTrue(assignments.viewRightHolders(1).containsAll(List.of("manager_a", "associate_contract", ADMIN)));
            assertFalse(assignments.associates(1).contains("manager_a"));
            assertFalse(assignments.associates(1).contains(ADMIN));
            var unknown = org.junit.jupiter.api.Assertions.assertThrows(
                    de.oopexpert.checkit.domain.shared.NotFoundException.class,
                    () -> assignments.assignAssociate(1, "unknown_user"));
            assertEquals("USER_NOT_FOUND", unknown.code());
            assertEquals(1, currentSecurity().getUsersWithAuthority(currentSecurity().getRights().stream()
                    .filter(right -> right.name().equals("CHECKIT_CLIENT_VIEW")).findFirst().orElseThrow().authorityId(),
                    new SecuredObjectId(1, CLIENT_TYPE)).stream().filter(user -> user.name().equals(ADMIN)).count());

            var managerConflict = org.junit.jupiter.api.Assertions.assertThrows(
                    de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                    () -> assignments.assignAssociate(1, "manager_a"));
            assertEquals("ASSOCIATE_VIA_MANAGER", managerConflict.code());
            assertEquals(List.of(new de.oopexpert.checkit.domain.shared.FieldError(
                    "username", "ASSOCIATE_VIA_MANAGER")), managerConflict.fieldErrors());
            assertFalse(currentSecurity().getPermission(SubjectId.of(currentSecurity().getUsers().stream()
                    .filter(user -> user.name().equals("manager_a")).findFirst().orElseThrow().id()),
                    roleAuthority("ROLE_ASSOCIATE"), new SecuredObjectId(1, CLIENT_TYPE)).isPresent());
        });
        as("manager_a", () -> {
            assertEquals(List.of("associate_contract", "inspector"), assignments.associates(1).stream().sorted().toList());
            assertEquals(List.of("associate_contract", "inspector", "manager_a", ADMIN),
                    assignments.viewRightHolders(1).stream().sorted().toList());
            return null;
        });
    }

    @Test
    void managerAssignsInspectorWithinCeilingAndCannotAssignManagerOrActOnForeignClient() {
        admin(() -> createTestUser("target_inspector"));
        admin(() -> createTestUser("target_ceiling"));
        admin(() -> grant("target_inspector", roleAuthority("ROLE_ASSOCIATE"), new SecuredObjectId(1, CLIENT_TYPE)));
        admin(() -> grant("target_ceiling", roleAuthority("ROLE_ASSOCIATE"), new SecuredObjectId(1, CLIENT_TYPE)));
        admin(() -> grant("inspector", roleAuthority("ROLE_ASSOCIATE"), new SecuredObjectId(1, CLIENT_TYPE)));
        admin(() -> grant("inspector", roleAuthority("ROLE_ASSOCIATE"), new SecuredObjectId(2, CLIENT_TYPE)));
        admin(() -> grant("manager_a", roleAuthority("ROLE_ASSOCIATE"), new SecuredObjectId(1, CLIENT_TYPE)));
        admin(() -> grant("manager_b", roleAuthority("ROLE_MANAGER"), new SecuredObjectId(1, CLIENT_TYPE)));
        de.oopexpert.security.domain.model.ids.SubjectId[] targetSubject = new de.oopexpert.security.domain.model.ids.SubjectId[1];
        de.oopexpert.security.domain.model.ids.SubjectId[] ceilingSubject = new de.oopexpert.security.domain.model.ids.SubjectId[1];
        admin(() -> targetSubject[0] = currentSecurity().getUsers().stream()
                .filter(candidate -> candidate.name().equals("target_inspector")).findFirst().orElseThrow().subjectId());
        admin(() -> ceilingSubject[0] = currentSecurity().getUsers().stream()
                .filter(candidate -> candidate.name().equals("target_ceiling")).findFirst().orElseThrow().subjectId());
        as("manager_a", () -> {
            assertTrue(assignments.associates(1).contains("target_inspector"));
            assertFalse(assignments.associates(1).contains("manager_b"));
            assertFalse(assignments.associates(1).contains("manager_a"));
            assertFalse(assignments.associates(1).contains(ADMIN));
            assertThrows(de.oopexpert.checkit.domain.identity.AccessDeniedException.class,
                    () -> assignments.assignInspector(2, "target_inspector"));
            assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                    () -> assignments.assignInspector(1, "manager_a"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.assignInspector(1, "target_inspector"));
            assertEquals(Set.of("inspector", "target_inspector"),
                    Set.copyOf(assignments.inspectors(1)));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.revokeInspector(1, "target_inspector"));
            assertFalse(currentSecurity().getPermission(targetSubject[0], roleAuthority("ROLE_INSPECTOR"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isPresent());
            assertTrue(assignments.managers(1).contains("manager_a"));
            assertTrue(assignments.inspectRightHolders(1).contains("manager_a"));
            assertFalse(assignments.inspectors(1).contains("manager_a"));
            assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                    () -> assignments.revokeInspector(1, "manager_a"));

            assertTrue(currentSecurity().getPermission(targetSubject[0], roleAuthority("ROLE_MANAGER"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isEmpty());

            AuthorityRefPort managerRoleAsInspector = new AuthorityRefPort() {
                @Override public java.util.Map<String, de.oopexpert.checkit.domain.client.AuthorityReference> findAll() {
                    var alteredReferences = new java.util.LinkedHashMap<>(storedAuthorityReferences());
                    alteredReferences.put("ROLE_INSPECTOR", new de.oopexpert.checkit.domain.client.AuthorityReference(
                            "ROLE", roleAuthority("ROLE_MANAGER").value()));
                    return java.util.Map.copyOf(alteredReferences);
                }
                @Override public void complete(java.util.Map<String, de.oopexpert.checkit.domain.client.AuthorityReference> values) { }
            };
            LibraryClientAssignment adapterAttemptingManager = new LibraryClientAssignment(
                    currentLibrarySecurity(), managerRoleAsInspector, new SecurityExceptionTranslator());
            assertThrows(de.oopexpert.checkit.domain.identity.AccessDeniedException.class,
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
                    new SecuredObjectId(1, CLIENT_TYPE)).isEmpty());
        });
    }

    @Test
    void promotionKeepsAssociateAndInspectorAndManagerRevokeRemovesAllThreeRoles() {
        SubjectId[] managerRevokeSubject = new SubjectId[1];
        admin(() -> {
            grant("target", roleAuthority("ROLE_ASSOCIATE"), new SecuredObjectId(1, CLIENT_TYPE));
            grant("target", roleAuthority("ROLE_INSPECTOR"), new SecuredObjectId(1, CLIENT_TYPE));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.assignManager(1, "target"));
            managerRevokeSubject[0] = SubjectId.of(userId("target"));
            assertTrue(currentSecurity().getPermission(SubjectId.of(userId("target")), roleAuthority("ROLE_ASSOCIATE"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isPresent());
            assertTrue(assignments.inspectors(1).contains("target"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.revokeManager(1, "target"));
            assertFalse(assignments.managers(1).contains("target"));
            assertTrue(currentSecurity().getPermission(SubjectId.of(userId("target")), roleAuthority("ROLE_ASSOCIATE"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isEmpty());
            assertFalse(assignments.inspectors(1).contains("target"));
        });
        admin(() -> {
            assertTrue(currentSecurity().getPermission(managerRevokeSubject[0], roleAuthority("ROLE_MANAGER"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isEmpty());
        });
        as("target", () -> {
            assertTrue(clientAccess.myClientRoles().isEmpty(), "Mandant ist nach Entzug aller Rollen nicht mehr sichtbar");
            return null;
        });
    }

}
