package de.oopexpert.checkit.adapters.outbound.security;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import de.oopexpert.checkit.AuthorityRefPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.adapters.outbound.persistence.JdbcAuthorityRefRepository;
import de.oopexpert.checkit.domain.client.AuthorityReference;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import de.oopexpert.security.bootstrap.SecurityConfig;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/**
 * PostgreSQL contract for assignment, reader-count reconciliation and partial-failure recovery through the production
 * adapter; an InMemory fake cannot establish database-backed permission resolution or persisted grants.
 */
@Tag("integration")
class LibraryClientAssignmentPostgresContractIT extends LibraryClientAssignmentContractTest {
    private TestDatabase database;
    private HikariDataSource dataSource;
    private JdbcAuthorityRefRepository authorityRepository;

    @Override protected SecurityConfig securityConfig() {
        return defaultSecurityConfig().withDataSource(dataSource,
                id -> id.typeId().equals(CLIENT_TYPE) && clients.containsKey(id.id())
                        ? java.util.Optional.of(clients.get(id.id())) : java.util.Optional.empty());
    }

    @Override protected void initializeFixturePersistence() {
        if (database == null) database = SharedPostgres.newDatabase();
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(4);
        dataSource = new HikariDataSource(config);
        var flyway = org.flywaydb.core.Flyway.configure().dataSource(dataSource)
                .locations("classpath:db/migration").validateOnMigrate(true).cleanDisabled(false).load();
        flyway.clean();
        flyway.migrate();
        authorityRepository = new JdbcAuthorityRefRepository(new DataSourcePort() {
            @Override public javax.sql.DataSource dataSource() { return dataSource; }
        });
    }

    @Override protected AuthorityRefPort createAuthorityRefPort() { return authorityRepository; }
    @Override protected Map<String, AuthorityReference> storedAuthorityReferences() { return authorityRepository.findAll(); }
    @Override protected boolean supportsRestart() { return true; }

    @Override protected void afterAssignmentFixtureClosed() {
        if (dataSource != null) dataSource.close();
        dataSource = null;
        authorityRepository = null;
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

            createTestUser("target_partial_postgres");
            failNextAssignmentStep("assign_reader_before_reader_grant");
            org.junit.jupiter.api.Assertions.assertThrows(
                    de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException.class,
                    () -> assignments.assignManager(1, "target_partial_postgres"));
            assertTrue(assignments.managers(1).contains("target_partial_postgres"));
            assertFalse(readerPermissionExists("target_partial_postgres"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.assignManager(1, "target_partial_postgres"));
            assertTrue(readerPermissionExists("target_partial_postgres"));

            failNextAssignmentStep("revoke_reader_before_reader_revoke");
            org.junit.jupiter.api.Assertions.assertThrows(
                    de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException.class,
                    () -> assignments.revokeManager(1, "target_partial_postgres"));
            assertFalse(assignments.managers(1).contains("target_partial_postgres"));
            assertTrue(readerPermissionExists("target_partial_postgres"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.revokeManager(1, "target_partial_postgres"));
            assertFalse(readerPermissionExists("target_partial_postgres"));
        });
    }

    @Test
    void managerAssignsInspectorWithinCeilingAndCannotAssignManagerOrActOnForeignClient() {
        admin(() -> createTestUser("target_inspector_postgres"));
        admin(() -> createTestUser("target_ceiling_postgres"));
        admin(() -> grant("target_inspector_postgres", roleAuthority("ROLE_ASSOCIATE"),
                new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)));
        admin(() -> grant("target_ceiling_postgres", roleAuthority("ROLE_ASSOCIATE"),
                new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)));
        admin(() -> grant("manager_a", roleAuthority(READER_REFERENCE), currentLibrarySecurity().rootTarget()));
        admin(() -> grant("manager_b", roleAuthority("ROLE_MANAGER"),
                new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)));
        de.oopexpert.security.domain.model.ids.SubjectId[] targetSubject =
                new de.oopexpert.security.domain.model.ids.SubjectId[1];
        de.oopexpert.security.domain.model.ids.SubjectId[] ceilingSubject =
                new de.oopexpert.security.domain.model.ids.SubjectId[1];
        admin(() -> targetSubject[0] = currentSecurity().getUsers().stream()
                .filter(candidate -> candidate.name().equals("target_inspector_postgres"))
                .findFirst().orElseThrow().subjectId());
        admin(() -> ceilingSubject[0] = currentSecurity().getUsers().stream()
                .filter(candidate -> candidate.name().equals("target_ceiling_postgres"))
                .findFirst().orElseThrow().subjectId());

        as("manager_a", () -> {
            assertTrue(assignments.associates(1).contains("target_inspector_postgres"));
            assertFalse(assignments.associates(1).contains("manager_a"));
            assertFalse(assignments.associates(1).contains(ADMIN));
            assertThrows(de.oopexpert.checkit.domain.identity.AccessDeniedException.class,
                    () -> assignments.assignInspector(2, "target_inspector_postgres"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.assignInspector(1, "target_inspector_postgres"));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.UNCHANGED,
                    assignments.assignInspector(1, "TARGET_INSPECTOR_POSTGRES"));
            assertThrows(de.oopexpert.checkit.domain.shared.FieldConflictException.class,
                    () -> assignments.assignInspector(1, "manager_a"));
            assertEquals(Set.of("inspector", "target_inspector_postgres"),
                    Set.copyOf(assignments.inspectors(1)));
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.revokeInspector(1, "target_inspector_postgres"));
            assertTrue(assignments.managers(1).contains("manager_a"));
            assertTrue(assignments.inspectRightHolders(1).contains("manager_a"));
            assertFalse(assignments.inspectors(1).contains("manager_a"));

            assertFalse(currentSecurity().getPermission(targetSubject[0], roleAuthority("ROLE_INSPECTOR"),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)).isPresent());
            assertTrue(currentSecurity().getPermission(targetSubject[0], roleAuthority("ROLE_MANAGER"),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)).isEmpty());

            AuthorityRefPort managerAsInspector = new AuthorityRefPort() {
                @Override public Map<String, AuthorityReference> findAll() {
                    var alteredReferences = new java.util.LinkedHashMap<>(storedAuthorityReferences());
                    alteredReferences.put("ROLE_INSPECTOR", new AuthorityReference("ROLE",
                            roleAuthority("ROLE_MANAGER").value()));
                    return Map.copyOf(alteredReferences);
                }
                @Override public void complete(Map<String, AuthorityReference> values) { }
            };
            LibraryClientAssignment adapterAttemptingManager = new LibraryClientAssignment(
                    currentLibrarySecurity(), managerAsInspector, new SecurityExceptionTranslator());
            assertThrows(de.oopexpert.checkit.domain.identity.AccessDeniedException.class,
                    () -> adapterAttemptingManager.assignInspector(1, "target_ceiling_postgres"));
            assertTrue(currentSecurity().getPermission(ceilingSubject[0], roleAuthority("ROLE_MANAGER"),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)).isEmpty());
            assertThrows(de.oopexpert.checkit.domain.identity.AccessDeniedException.class,
                    () -> assignments.assignInspector(2, "target_inspector_postgres"));
            return null;
        });

        admin(() -> {
            assertTrue(currentSecurity().getPermission(targetSubject[0], roleAuthority("ROLE_MANAGER"),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(1, CLIENT_TYPE)).isEmpty());
            assertTrue(currentSecurity().getPermission(targetSubject[0], roleAuthority("ROLE_INSPECTOR"),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(2, CLIENT_TYPE)).isEmpty());
        });
    }
}
