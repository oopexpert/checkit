package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import de.oopexpert.security.domain.model.ids.SubjectId;
import org.junit.jupiter.api.Test;

class LibraryClientAssignmentInMemoryContractTest extends LibraryClientAssignmentContractTest {
    @Test
    void legacyInspectorListingRemainsAvailableWhileAssociateAssignmentFailsClosed() {
        var legacyReferences = new java.util.LinkedHashMap<>(storedAuthorityReferences());
        legacyReferences.remove("RIGHT_VIEW");
        legacyReferences.remove("ROLE_ASSOCIATE");
        replaceAssignmentReferences(legacyReferences);

        as("manager_a", () -> {
            assertEquals(List.of("inspector"), assignments.inspectors(1));
            assertTrue(assignments.associates(1).isEmpty());
            var failure = assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                    () -> assignments.assignInspector(1, "inspector"));
            assertEquals("ASSOCIATE_REQUIRED", failure.code());
            return null;
        });
    }

    @Test
    void inspectorGrantRejectsNonAssociatesAndChecksManagerBeforeMembership() {
        admin(() -> {
            createTestUser("foreign_member");
            grant("foreign_member", roleAuthority("ROLE_ASSOCIATE"),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(2, CLIENT_TYPE));
        });

        as("manager_a", () -> {
            var unknown = assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                    () -> assignments.assignInspector(1, "not_a_user"));
            var foreign = assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                    () -> assignments.assignInspector(1, "foreign_member"));
            var administrator = assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                    () -> assignments.assignInspector(1, ADMIN));
            assertEquals("ASSOCIATE_REQUIRED", unknown.code());
            assertEquals(unknown.code(), foreign.code());
            assertEquals(unknown.code(), administrator.code());
            assertEquals(unknown.fieldErrors(), foreign.fieldErrors());
            assertEquals(unknown.fieldErrors(), administrator.fieldErrors());

            var manager = assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                    () -> assignments.assignInspector(1, "manager_a"));
            assertEquals("INSPECTOR_VIA_MANAGER", manager.code());
            assertEquals(List.of(new de.oopexpert.checkit.domain.shared.FieldError(
                    "username", "INSPECTOR_VIA_MANAGER")), manager.fieldErrors());
            return null;
        });
    }

    @Test
    void inspectorGrantSerializesWithAssociateRevocationAndNeverLeavesInspectorAlone() throws Exception {
        admin(() -> {
            createTestUser("race_member");
            assignments.assignAssociate(1, "race_member");
        });
        CountDownLatch checked = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        CountDownLatch revocationStarted = new CountDownLatch(1);
        AtomicBoolean firstCheckpoint = new AtomicBoolean(true);
        onAssignmentStep(step -> {
            if (!step.equals("assign_inspector_after_associate_check") || !firstCheckpoint.compareAndSet(true, false)) return;
            checked.countDown();
            try {
                if (!release.await(5, TimeUnit.SECONDS)) throw new AssertionError("inspector assignment checkpoint timed out");
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                throw new AssertionError(interrupted);
            }
        });
        ExecutorService workers = Executors.newFixedThreadPool(2);
        try {
            Future<?> assign = workers.submit(() -> as("manager_a", () -> assignments.assignInspector(1, "race_member")));
            assertTrue(checked.await(5, TimeUnit.SECONDS));
            Future<?> revoke = workers.submit(() -> {
                revocationStarted.countDown();
                return as(ADMIN, () -> assignments.revokeAssociate(1, "race_member"));
            });
            assertTrue(revocationStarted.await(5, TimeUnit.SECONDS));
            assertFalse(isCompleteWithin(revoke, 300, TimeUnit.MILLISECONDS),
                    "associate revoke must wait for the inspector grant at the shared lock");
            release.countDown();
            assign.get(5, TimeUnit.SECONDS);
            revoke.get(5, TimeUnit.SECONDS);
            admin(() -> {
                assertFalse(assignments.inspectors(1).contains("race_member"));
                assertFalse(assignments.associates(1).contains("race_member"));
            });
        } finally {
            release.countDown();
            workers.shutdownNow();
            onAssignmentStep(step -> { });
        }
    }

    @Test
    void managerRevokeRemovesInspectorThenAssociateThenManagerAndRetryKeepsManagerUntilLastStep() {
        admin(() -> {
            grant("target", roleAuthority("ROLE_ASSOCIATE"),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE));
            grant("target", roleAuthority("ROLE_INSPECTOR"),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE));
            assignments.assignManager(1, "target");
        });

        AtomicBoolean observedSafeBoundary = new AtomicBoolean();
        onAssignmentStep(step -> {
            if (!step.equals("revoke_manager_before_associate_revoke")) return;
            assertTrue(currentSecurity().getPermission(SubjectId.of(userId("target")), roleAuthority("ROLE_INSPECTOR"),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)).isEmpty(),
                    "Pruefer-Berechtigung wird vor Zugehoerigkeit entzogen");
            assertTrue(currentSecurity().getPermission(SubjectId.of(userId("target")), roleAuthority("ROLE_ASSOCIATE"),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)).isPresent(),
                    "Zugehoerigkeit bleibt am Hook vor ihrem Entzug bestehen");
            observedSafeBoundary.set(true);
        });
        try {
            failNextAssignmentStep("revoke_manager_before_associate_revoke");
            admin(() -> assertThrows(de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException.class,
                    () -> assignments.revokeManager(1, "target")));
        } finally {
            onAssignmentStep(step -> { });
        }
        assertTrue(observedSafeBoundary.get());
        admin(() -> {
            assertTrue(assignments.managers(1).contains("target"));
            assertFalse(assignments.inspectors(1).contains("target"));
            assertTrue(currentSecurity().getPermission(SubjectId.of(userId("target")), roleAuthority("ROLE_ASSOCIATE"),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)).isPresent());
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.revokeManager(1, "target"));
            assertFalse(assignments.managers(1).contains("target"));
            assertTrue(currentSecurity().getPermission(SubjectId.of(userId("target")), roleAuthority("ROLE_ASSOCIATE"),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)).isEmpty());
        });
    }

    @Test
    void revokeCascadesInspectorBeforeAssociationAndRetryHealsPartialFailure() {
        admin(() -> {
            createTestUser("cascade_member");
            assignments.assignAssociate(1, "cascade_member");
            assignments.assignInspector(1, "cascade_member");
            AtomicBoolean observedSafeBoundary = new AtomicBoolean();
            onAssignmentStep(step -> {
                if (step.equals("revoke_associate_before_associate_revoke")) {
                    assertTrue(currentSecurity().getPermission(SubjectId.of(userId("cascade_member")), roleAuthority("ROLE_ASSOCIATE"),
                            new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)).isPresent(),
                            "Pruefer-Berechtigung bleibt vorhanden, solange Zugehoerigkeit noch besteht");
                    assertFalse(currentSecurity().getPermission(SubjectId.of(userId("cascade_member")), roleAuthority("ROLE_INSPECTOR"),
                            new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)).isPresent(),
                            "Pruefer wird vor Zugehoerigkeit entzogen");
                    observedSafeBoundary.set(true);
                }
            });
            try {
                failNextAssignmentStep("revoke_associate_before_associate_revoke");
                assertThrows(de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException.class,
                        () -> assignments.revokeAssociate(1, "cascade_member"));
            } finally {
                onAssignmentStep(step -> { });
            }
            assertTrue(observedSafeBoundary.get());
            assertTrue(assignments.associates(1).contains("cascade_member"));
            assertFalse(assignments.inspectors(1).contains("cascade_member"));
            var healed = assignments.revokeAssociate(1, "cascade_member");
            assertTrue(healed.associateRevoked());
            assertFalse(healed.inspectorRevoked());
            assertFalse(assignments.associates(1).contains("cascade_member"));
            assertFalse(assignments.inspectors(1).contains("cascade_member"));

            createTestUser("associate_only");
            assignments.assignAssociate(1, "associate_only");
            assertTrue(assignments.revokeAssociate(1, "associate_only").associateRevoked());

            assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                    () -> assignments.revokeAssociate(1, "manager_a"));
        });
    }

    @Test
    void managerRevokesExplicitInspectorRoleWithoutReaderAndCannotRevokeManagerRole() {
        as("manager_a", () -> {
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.revokeInspector(1, "inspector"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.UNCHANGED,
                    assignments.revokeInspector(1, "inspector"));
            assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                    () -> assignments.revokeInspector(1, "manager_a"));
            return null;
        });
        admin(() -> {
            assertTrue(assignments.inspectRightHolders(1).contains("manager_a"));
            assertFalse(currentSecurity().getPermission(currentSecurity().getUsers().stream()
                    .filter(user -> user.name().equals("inspector")).findFirst().orElseThrow().subjectId(),
                    roleAuthority("ROLE_INSPECTOR"), new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)).isPresent());
        });
    }
    private static boolean isCompleteWithin(Future<?> future, long timeout, TimeUnit unit) throws Exception {
        try {
            future.get(timeout, unit);
            return true;
        } catch (java.util.concurrent.TimeoutException stillWaiting) {
            return false;
        }
    }
}
