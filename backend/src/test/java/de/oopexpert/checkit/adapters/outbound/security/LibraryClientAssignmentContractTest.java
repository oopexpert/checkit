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
import java.util.concurrent.atomic.AtomicInteger;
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
            assertThrows(de.oopexpert.checkit.domain.assignment.UserSelectionUnavailableException.class,
                    assignments::listUsernames);
            assertThrows(de.oopexpert.checkit.domain.assignment.UserSelectionUnavailableException.class,
                    () -> assignments.userExists("manager_a"));
            assertThrows(de.oopexpert.checkit.domain.assignment.UserSelectionUnavailableException.class,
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
            assertEquals(List.of("associate_contract"), assignments.associates(1));
            assertTrue(assignments.viewRightHolders(1).containsAll(List.of("manager_a", "associate_contract", ADMIN)));
            assertFalse(assignments.associates(1).contains("manager_a"));
            assertFalse(assignments.associates(1).contains(ADMIN));
            var unknown = org.junit.jupiter.api.Assertions.assertThrows(
                    de.oopexpert.checkit.domain.shared.NotFoundException.class,
                    () -> assignments.assignAssociate(1, "unknown_user"));
            assertEquals("USER_NOT_FOUND", unknown.code());
            assertEquals(1, currentSecurity().getUsersWithAuthority(securityRight("CHECKIT_CLIENT_VIEW"),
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
            assertEquals(List.of("associate_contract"), assignments.associates(1));
            assertEquals(List.of("associate_contract", "manager_a", ADMIN),
                    assignments.viewRightHolders(1).stream().sorted().toList());
            return null;
        });
    }

    @Test
    void readerRoleCountAcrossClientsIsReconciled() {
        admin(() -> {
            createTestUser("target_count");
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED, assignments.assignManager(1, "target_count"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED, assignments.assignManager(2, "target_count"));
            assertTrue(readerPermissionExists("target_count"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED, assignments.revokeManager(1, "target_count"));
            assertTrue(readerPermissionExists("target_count"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED, assignments.revokeManager(2, "target_count"));
            assertFalse(readerPermissionExists("target_count"));
        });
    }

    @Test
    void partialReaderGrantAndRevokeFailuresAreHealedByRetry() {
        admin(() -> {
            createTestUser("target_partial");
            failNextAssignmentStep("assign_reader_before_reader_grant");
            assertThrows(de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException.class,
                    () -> assignments.assignManager(1, "target_partial"));
            assertTrue(assignments.managers(1).contains("target_partial"));
            assertFalse(readerPermissionExists("target_partial"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED, assignments.assignManager(1, "target_partial"));
            assertTrue(readerPermissionExists("target_partial"));

            failNextAssignmentStep("revoke_reader_before_reader_revoke");
            assertThrows(de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException.class,
                    () -> assignments.revokeManager(1, "target_partial"));
            assertFalse(assignments.managers(1).contains("target_partial"));
            assertTrue(readerPermissionExists("target_partial"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED, assignments.revokeManager(1, "target_partial"));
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
            assertThrows(de.oopexpert.checkit.domain.identity.AccessDeniedException.class,
                    () -> assignments.assignInspector(2, "target_inspector"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.assignInspector(1, "target_inspector"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.UNCHANGED,
                    assignments.assignInspector(1, "TARGET_INSPECTOR"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.assignInspector(1, "manager_a"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.assignInspector(1, "manager_b"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.UNCHANGED,
                    assignments.assignInspector(1, "MANAGER_A"));
            assertEquals(Set.of("inspector", "manager_a", "manager_b", "target_inspector"),
                    Set.copyOf(assignments.inspectors(1)));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.revokeInspector(1, "manager_a"));
            assertTrue(assignments.managers(1).contains("manager_a"));
            assertTrue(assignments.inspectRightHolders(1).contains("manager_a"));
            assertFalse(assignments.inspectors(1).contains("manager_a"));
            assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                    () -> assignments.revokeInspector(1, "manager_a"));

            assertTrue(currentSecurity().getPermission(targetSubject[0], roleAuthority("ROLE_INSPECTOR"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isPresent());
            assertTrue(currentSecurity().getPermission(targetSubject[0], roleAuthority("ROLE_MANAGER"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isEmpty());

            AuthorityRefPort managerRoleAsInspector = new AuthorityRefPort() {
                @Override public java.util.Map<String, de.oopexpert.checkit.domain.client.AuthorityReference> findAll() {
                    return java.util.Map.of("ROLE_INSPECTOR", new de.oopexpert.checkit.domain.client.AuthorityReference(
                            "ROLE", roleAuthority("ROLE_MANAGER").value()));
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
                    new SecuredObjectId(1, CLIENT_TYPE)).isPresent());
        });
    }

    @Test
    void removalUnregistersAllAssignmentsAndReleasesOnlyOrphanedReaders() {
        admin(() -> {
            createTestUser("anna");
            createTestUser("bob");
            createTestUser("carol");
            assignments.assignManager(1, "anna");
            assignments.assignManager(1, "bob");
            assignments.assignManager(2, "bob");
            createTestUser("associate_removal");
            assignments.assignAssociate(1, "associate_removal");
            assertTrue(currentSecurity().getPermission(subject("associate_removal"), roleAuthority("ROLE_ASSOCIATE"),
                    new SecuredObjectId(1, CLIENT_TYPE)).isPresent(), "Vorbedingung: explizite Zugehoerigkeit liegt vor");
            assignments.assignInspector(1, "carol");
            assignments.releaseReaders(1, List.of("anna", "bob"));
            assertFalse(readerPermissionExists("anna"), "anna verliert die Leserolle bereits vor dem Unregister");
            assertTrue(readerPermissionExists("bob"), "bob behält die Leserolle wegen seines weiteren Mandats");
            assertTrue(assignments.managers(1).containsAll(List.of("anna", "bob")),
                    "Mandatsrechte auf A bleiben bis zum Unregister bestehen");
            assertTrue(assignments.inspectors(1).contains("carol"),
                    "Prüferrecht auf A bleibt bis zum Unregister bestehen");
        });

        as("anna", () -> {
            assertEquals(List.of("anna"), currentSecurity().getUsers().stream()
                    .map(de.oopexpert.security.ports.inbound.view.UserView::name).toList(),
                    "anna kann nach der Leserollenbereinigung und vor dem Unregister nur sich selbst abfragen");
            return null;
        });

        admin(() -> {
            clientAccess.ensureUnregistered(1);
            assignments.releaseReaders(1, List.of("anna", "bob"));
            clientAccess.ensureUnregistered(1);

            List<AuthorityId> clientRights = List.of(securityRight(MANAGE_RIGHT), securityRight(INSPECT_RIGHT));
            SecuredObjectId removedClient = new SecuredObjectId(1, CLIENT_TYPE);
            for (String username : List.of("anna", "bob", "carol")) {
                SubjectId subject = subject(username);
                for (AuthorityId right : clientRights) {
                    assertFalse(currentSecurity().getPermittedSecuredObjects(subject, right,
                            ClientSecuredObject.class).stream().anyMatch(client -> client.id().id() == 1));
                    assertFalse(currentSecurity().getUsersWithAuthority(right, removedClient).stream()
                            .anyMatch(user -> user.name().equals(username)));
                }
            }
            assertTrue(currentSecurity().getUsersWithAuthority(securityRight("CHECKIT_CLIENT_VIEW"), removedClient).stream()
                    .noneMatch(user -> user.name().equals("associate_removal")),
                    "Mandantenabmeldung entfernt auch die Zugehoerigen-Berechtigung");
            assertTrue(currentSecurity().getPermission(subject("associate_removal"), roleAuthority("ROLE_ASSOCIATE"),
                    removedClient).isEmpty(), "Zugehoerigkeit ist nach Unregister nicht mehr wirksam");
            assertTrue(currentSecurity().getPermittedSecuredObjects(subject("bob"), securityRight(MANAGE_RIGHT),
                    ClientSecuredObject.class).stream().anyMatch(client -> client.id().id() == 2));
            assertFalse(readerPermissionExists("anna"));
            assertTrue(readerPermissionExists("bob"));

            clientAccess.ensureRegistered(1);
            assignments.assignManager(1, "anna");
            assertTrue(assignments.managers(1).contains("anna"));
        });
    }

    @Test
    void failureBeforeUnregisterRestoresReadersAndRetryCompletes() {
        admin(() -> {
            createTestUser("removal_anna");
            createTestUser("removal_bob");
            createTestUser("removal_carol");
            assignments.assignManager(1, "removal_anna");
            assignments.assignManager(1, "removal_bob");
            assignments.assignManager(1, "removal_carol");
            AtomicInteger revokeSteps = new AtomicInteger();
            onAssignmentStep(step -> {
                if (step.equals("release_before_reader_revoke") && revokeSteps.incrementAndGet() == 2) {
                    throw new IllegalStateException("injected failure after first reader revoke");
                }
            });
            try {
                assertThrows(IllegalStateException.class,
                        () -> assignments.releaseReaders(1, List.of("removal_anna", "removal_carol")));
            } finally {
                onAssignmentStep(step -> { });
            }
            assertFalse(readerPermissionExists("removal_anna"));
            assertTrue(readerPermissionExists("removal_carol"));
            assertTrue(assignments.managers(1).containsAll(List.of("removal_anna", "removal_bob", "removal_carol")));
            assignments.reconcileReaders(List.of("removal_anna", "removal_carol"));
            assertTrue(readerPermissionExists("removal_anna"));
            assignments.releaseReaders(1, List.of("removal_anna", "removal_carol"));
            clientAccess.ensureUnregistered(1);
            assertFalse(readerPermissionExists("removal_anna"));
            assertFalse(readerPermissionExists("removal_carol"));
        });
    }

    private SubjectId subject(String username) {
        return currentSecurity().getUsers().stream().filter(user -> user.name().equals(username))
                .findFirst().orElseThrow().subjectId();
    }

    private AuthorityId securityRight(String name) {
        return currentSecurity().getRights().stream().filter(right -> right.name().equals(name))
                .findFirst().orElseThrow().authorityId();
    }

}
