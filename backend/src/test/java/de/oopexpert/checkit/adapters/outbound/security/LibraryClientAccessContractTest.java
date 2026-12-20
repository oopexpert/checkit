package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import de.oopexpert.checkit.domain.client.AuthorityReference;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.assignment.AssignmentChange;
import de.oopexpert.checkit.AuthorityRefPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.checkit.application.ClientAccessService;
import de.oopexpert.security.bootstrap.SecurityConfig;
import de.oopexpert.security.domain.model.SecurityAction;
import de.oopexpert.security.domain.model.SecuritySystem;
import de.oopexpert.security.domain.model.ids.AuthorityId;
import de.oopexpert.security.domain.model.ids.SecuredObjectId;
import de.oopexpert.security.domain.model.ids.SubjectId;
import de.oopexpert.security.domain.model.ids.UserId;
import de.oopexpert.security.domain.model.ids.RoleId;
import de.oopexpert.security.domain.model.ids.RightId;
import de.oopexpert.security.domain.model.exception.AccessDeniedException;
import de.oopexpert.security.domain.model.exception.PrivilegeEscalationException;
import de.oopexpert.security.ports.inbound.SecurityUseCase;
import de.oopexpert.security.ports.inbound.command.ChangeOwnPasswordCommand;
import de.oopexpert.security.ports.inbound.command.AddRightToRoleCommand;
import de.oopexpert.security.ports.inbound.command.CreateRightCommand;
import de.oopexpert.security.ports.inbound.command.CreateRoleCommand;
import de.oopexpert.security.ports.inbound.command.CreateUserCommand;
import de.oopexpert.security.ports.inbound.command.GrantPermissionCommand;
import de.oopexpert.security.ports.inbound.command.LoginCommand;
import de.oopexpert.security.ports.inbound.command.SetAllowedAuthoritiesCommand;
import de.oopexpert.security.ports.inbound.command.SetGrantableAuthoritiesCommand;
import de.oopexpert.security.ports.inbound.command.UpdateUserCommand;
import de.oopexpert.security.ports.inbound.view.PermissionView;
import de.oopexpert.security.ports.inbound.view.RoleView;
import de.oopexpert.security.ports.inbound.view.UserView;
import de.oopexpert.checkit.support.TestPasswordHasher;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Gemeinsame Security-1.1.0-Vertragsszenarien; konkrete Klassen fuehren sie gegen beide Stores aus. */
abstract class LibraryClientAccessContractTest {
    static final String ADMIN = "security_admin";
    static final String INITIAL_PASSWORD = "Initial-Admin-Password-1";
    static final String PASSWORD = "Changed-Admin-Password-2";
    static final String USER_PASSWORD = "User-Password-123";
    static final String CLIENT_TYPE = ClientSecuredObject.class.getName();
    static final String INSPECT_RIGHT = "CHECKIT_CLIENT_INSPECT";
    static final String MANAGE_RIGHT = "CHECKIT_CLIENT_MANAGE";
    static final String VIEW_RIGHT = "CHECKIT_CLIENT_VIEW";
    static final String INSPECTOR_ROLE = "CheckIt Inspector";
    static final String MANAGER_ROLE = "CheckIt Manager";
    static final String ASSOCIATE_ROLE = "CheckIt Client Associate";

    protected final Map<Long, ClientSecuredObject> clients = new LinkedHashMap<>();
    private Map<String, AuthorityReference> testReferences = Map.of();
    private LibrarySecurity librarySecurity;
    private SecurityUseCase security;
    private LibraryClientAccess clientAccess;
    private AuthorityRefPort authorityRefPort;
    private ClientAccessService service;
    protected LibraryClientAssignment assignments;
    private final Map<String, UserId> users = new LinkedHashMap<>();
    private AuthorityId inspectRight;
    private AuthorityId manageRight;
    private AuthorityId viewRight;
    private AuthorityId inspector;
    private AuthorityId manager;
    private AuthorityId associate;
    private AuthorityId userRead;
    private AuthorityId legacyReaderRole;
    private RoleId managerRoleId;
    private RightId inspectRightId;
    private SecuredObjectId root;

    protected SecurityConfig defaultSecurityConfig() {
        return SecurityConfig.defaults().withInitialAdminPassword(INITIAL_PASSWORD)
                .withPasswordHasher(new TestPasswordHasher())
                .withBusinessObjectResolver(id -> java.util.Optional.ofNullable(
                        id.typeId().equals(CLIENT_TYPE) ? clients.get(id.id()) : null));
    }

    protected SecurityConfig securityConfig() { return defaultSecurityConfig(); }

    protected AuthorityRefPort createAuthorityRefPort() {
        return new AuthorityRefPort() {
            @Override public Map<String, AuthorityReference> findAll() { return testReferences; }
            @Override public void complete(Map<String, AuthorityReference> values) { testReferences = Map.copyOf(values); }
        };
    }

    protected LibraryClientAccess createClientAccess(LibrarySecurity library, AuthorityRefPort refs) {
        return new LibraryClientAccess(library, new SecurityExceptionTranslator(), refs,
                new de.oopexpert.checkit.ClientExistencePort() {
                    @Override public boolean exists(long clientId) { return clients.containsKey(clientId); }
                    @Override public List<Long> allIds() { return List.copyOf(clients.keySet()); }
                }) {
            @Override
            protected void bootstrapStepCompleted(String step) {
                RuntimeException injected = failStep != null && failStep.equals(step)
                        ? new IllegalStateException("injected bootstrap step failure") : failAtStep(step);
                if (failStep != null && failStep.equals(step)) failStep = null;
                if (injected != null) throw injected;
                if (step.equals("associate_migration")) associateMigrationRuns++;
                if (step.equals("associate_migration_granted")) migrationGrantCount++;
                if (step.equals("associate_migration_granted") && migrationGrantCount == failMigrationGrantNumber) {
                    failMigrationGrantNumber = 0;
                    throw new IllegalStateException("injected migration grant failure");
                }
            }
        };
    }

    protected boolean supportsRestart() { return false; }

    protected LibraryClientAssignment createClientAssignment(LibrarySecurity library, AuthorityRefPort refs) {
        return new LibraryClientAssignment(library, refs, new SecurityExceptionTranslator());
    }

    private String failAssignmentStep;

    protected void failNextAssignmentStep(String step) { failAssignmentStep = step; }

    protected void assignmentStepCompleted(String step) {
        if (step.equals(failAssignmentStep)) {
            failAssignmentStep = null;
            throw new IllegalStateException("injected assignment checkpoint failure");
        }
    }

    private String failStep;

    private boolean elevated;
    private int migrationGrantCount;
    private int failMigrationGrantNumber;
    private int associateMigrationRuns;

    protected void failNextBootstrapStep(String step) { failStep = step; }
    protected void failOnMigrationGrant(int number) {
        failMigrationGrantNumber = number;
        migrationGrantCount = 0;
    }

    protected void initializePersistence() { }

    protected void removeManagerCeiling() {
        security.clearGrantableAuthorities(new de.oopexpert.security.ports.inbound.command.ClearGrantableAuthoritiesCommand(
                role(MANAGER_ROLE).id(), CLIENT_TYPE));
    }

    protected RuntimeException failAtStep(String step) { return null; }

    protected Map<String, AuthorityReference> storedAuthorityReferences() { return authorityRefPort.findAll(); }

    protected final SecurityUseCase security() { return security; }

    @BeforeEach
    void initializeFixture() { setUpSecurityFixture(); }

    void setUpSecurityFixture() {
        TestPasswordHasher.enabled(true);
        clients.put(1L, new ClientSecuredObject(1));
        clients.put(2L, new ClientSecuredObject(2));
        initializePersistence();
        authorityRefPort = createAuthorityRefPort();
        librarySecurity = createLibrarySecurity(securityConfig());
        security = librarySecurity.useCase();
        root = librarySecurity.rootTarget();
        clientAccess = createClientAccess(librarySecurity, authorityRefPort);
        assignments = createClientAssignment(librarySecurity, authorityRefPort);
        service = new ClientAccessService(new de.oopexpert.checkit.AuthenticationPort() {
            @Override public de.oopexpert.checkit.domain.identity.AuthenticatedUser currentUser() {
                return new de.oopexpert.checkit.domain.identity.AuthenticatedUser(elevated ? ADMIN : "manager_a", false, elevated, elevated);
            }
        }, clientAccess);
        security.login(new LoginCommand(ADMIN, INITIAL_PASSWORD));
        security.changeOwnPassword(new ChangeOwnPasswordCommand(INITIAL_PASSWORD, PASSWORD));
        for (String username : List.of("manager_a", "manager_b", "inspector", "inspector_second", "ordinary", "target")) {
            users.put(username, security.createUser(new CreateUserCommand(username, USER_PASSWORD)).id());
        }
        users.put("administrator_inspector", security.createUser(
                new CreateUserCommand("administrator_inspector", USER_PASSWORD)).id());
        registerClients();
        AuthorityId securityAdministratorRole = security.getRoles().stream()
                .filter(item -> item.name().equals("Security Administrator")).findFirst().orElseThrow().authorityId();
        Set<AuthorityId> initialRootAllowance = new java.util.LinkedHashSet<>(
                List.of(action(SecurityAction.USER_READ), action(SecurityAction.PERMISSION_GRANT), securityAdministratorRole));
        security.setAllowedAuthorities(new SetAllowedAuthoritiesCommand(SecuritySystem.class.getName(), initialRootAllowance));
        clientAccess.ensureAuthorities();
        readAuthorityReferences();
        userRead = action(SecurityAction.USER_READ);
        admin(() -> {
            users.put(ADMIN, security.getUsers().stream().filter(user -> user.name().equals(ADMIN))
                    .findFirst().orElseThrow().id());
            grant("administrator_inspector", action(SecurityAction.PERMISSION_GRANT), root);
            grant("manager_a", manager, client(1));
            grant("manager_b", manager, client(2));
            grant("inspector", inspector, client(1));
            grant("inspector_second", inspector, client(1));
            grant("manager_a", inspector, client(1));
            grant("inspector", inspector, client(2));
            grant("administrator_inspector", inspector, client(2));
            grant(ADMIN, inspector, client(2));
        });
        security.logout();
    }

    private void createLegacyReaderState() {
        admin(() -> {
            var readerRole = security.getRoles().stream()
                    .filter(role -> role.name().equals("CheckIt User Directory Reader"))
                    .findFirst().orElseGet(() -> security.createRole(new CreateRoleCommand("CheckIt User Directory Reader")));
            legacyReaderRole = readerRole.authorityId();
            var legacyManagerRole = security.getRoles().stream().filter(role -> role.name().equals(MANAGER_ROLE))
                    .findFirst().orElseThrow();
            AuthorityId userRead = action(SecurityAction.USER_READ);
            if (!readerRole.containedRights().contains(userRead)) {
                security.addRightToRole(new AddRightToRoleCommand(readerRole.id(), userRead));
            }
            if (!legacyManagerRole.containedRights().contains(readerRole.authorityId())) {
                security.addRightToRole(new AddRightToRoleCommand(legacyManagerRole.id(), readerRole.authorityId()));
            }
            Set<AuthorityId> rootAllowed = new java.util.LinkedHashSet<>(authorityIds(SecuritySystem.class.getName()));
            rootAllowed.add(readerRole.authorityId());
            security.setAllowedAuthorities(new SetAllowedAuthoritiesCommand(SecuritySystem.class.getName(), rootAllowed));
            for (String username : List.of("manager_a", "manager_b")) {
                if (security.getPermission(SubjectId.of(users.get(username)), readerRole.authorityId(), root).isEmpty()) {
                    security.grantPermission(new GrantPermissionCommand(SubjectId.of(users.get(username)),
                            readerRole.authorityId(), root));
                }
            }
            replaceAuthorityReferencesForTest(Map.of(
                    "RIGHT_INSPECT", new AuthorityReference("RIGHT", findRight(INSPECT_RIGHT).value()),
                    "RIGHT_MANAGE", new AuthorityReference("RIGHT", findRight(MANAGE_RIGHT).value()),
                    "ROLE_INSPECTOR", new AuthorityReference("ROLE", security.getRoles().stream()
                            .filter(role -> role.name().equals(INSPECTOR_ROLE)).findFirst().orElseThrow().authorityId().value()),
                    "ROLE_MANAGER", new AuthorityReference("ROLE", legacyManagerRole.authorityId().value()),
                    "ROLE_USER_DIRECTORY_READER", new AuthorityReference("ROLE", readerRole.authorityId().value()),
                    "RIGHT_USER_READ", new AuthorityReference("RIGHT", userRead.value())));
        });
    }

    private void prepareLegacyBootstrapFixture() {
        admin(() -> {
            var readerRole = security.getRoles().stream()
                    .filter(role -> role.name().equals("CheckIt User Directory Reader"))
                    .findFirst().orElseGet(() -> security.createRole(new CreateRoleCommand("CheckIt User Directory Reader")));
            legacyReaderRole = readerRole.authorityId();
            var legacyManagerRole = security.getRoles().stream().filter(role -> role.name().equals(MANAGER_ROLE))
                    .findFirst().orElseThrow();
            AuthorityId userRead = action(SecurityAction.USER_READ);
            if (!readerRole.containedRights().contains(userRead)) {
                security.addRightToRole(new AddRightToRoleCommand(readerRole.id(), userRead));
            }
            if (!legacyManagerRole.containedRights().contains(readerRole.authorityId())) {
                security.addRightToRole(new AddRightToRoleCommand(legacyManagerRole.id(), readerRole.authorityId()));
            }
            var rootAllowed = new java.util.LinkedHashSet<>(authorityIds(SecuritySystem.class.getName()));
            rootAllowed.add(readerRole.authorityId());
            security.setAllowedAuthorities(new SetAllowedAuthoritiesCommand(SecuritySystem.class.getName(), rootAllowed));
            for (String username : List.of("manager_a", "manager_b")) {
                if (security.getPermission(SubjectId.of(users.get(username)), readerRole.authorityId(), root).isEmpty()) {
                    security.grantPermission(new GrantPermissionCommand(SubjectId.of(users.get(username)),
                            readerRole.authorityId(), root));
                }
            }
            var legacy = new LinkedHashMap<>(storedAuthorityReferences());
            legacy.remove("RIGHT_VIEW");
            legacy.remove("ROLE_ASSOCIATE");
            legacy.put("ROLE_USER_DIRECTORY_READER", new AuthorityReference("ROLE", readerRole.authorityId().value()));
            replaceAuthorityReferencesForTest(legacy);
        });
    }


    @AfterEach
    void closeSecurityFixture() {
        if (security != null) security.logout();
        TestPasswordHasher.enabled(false);
        afterTestFixturesClosed();
    }

    /** Rolle-in-Rolle und Allowlist-Ergaenzung muessen gegen den echten Store geprueft werden. */
    @Test
    void managerHasViewThroughCompositionAndBootstrapCreatesRightsRolesAllowanceAndCeiling() {
        admin(() -> {
            assertFalse(security.getRoles().stream().anyMatch(role -> role.name().equals("CheckIt User Directory Reader")));
            assertTrue(security.getRights().stream().anyMatch(right -> right.name().equals(INSPECT_RIGHT)));
            assertTrue(security.getRights().stream().anyMatch(right -> right.name().equals(MANAGE_RIGHT)));
            assertTrue(security.getRights().stream().anyMatch(right -> right.name().equals(VIEW_RIGHT)));
            RoleView inspectorRole = role(INSPECTOR_ROLE);
            RoleView managerRole = role(MANAGER_ROLE);
            RoleView associateRole = role(ASSOCIATE_ROLE);
            assertEquals(Set.of(inspectRight), inspectorRole.containedRights());
            assertEquals(Set.of(viewRight), associateRole.containedRights());
            assertFalse(permissionExists(users.get("manager_a"), associate, client(1)),
                    "Manager VIEW composition is not an explicit Associate assignment");
            assertTrue(security.hasPermission(SubjectId.of(users.get("manager_a")), viewRight, client(1)),
                    "Manager hat VIEW ueber Komposition");
            assertEquals(Set.of(manageRight, inspector, associate, action(SecurityAction.PERMISSION_GRANT),
                    action(SecurityAction.PERMISSION_REVOKE), action(SecurityAction.PERMISSION_READ)),
                    managerRole.containedRights());
            assertFalse(security.hasPermission(SubjectId.of(users.get("inspector")), viewRight, client(1)),
                    "Inspector hat kein VIEW");
            assertEquals(Set.of(manager, inspector, associate), authorityIds(CLIENT_TYPE));
            assertFalse(security.getRoles().stream().anyMatch(role -> role.name().equals("CheckIt User Directory Reader")));
            assertFalse(authorityIds(SecuritySystem.class.getName()).stream()
                    .anyMatch(id -> id.equals(legacyReaderRole)));
            var ceiling = security.getGrantableAuthorities(CLIENT_TYPE).stream()
                    .filter(view -> view.holderRoleId().equals(managerRole.id())).findFirst().orElseThrow();
            assertEquals(Set.of(inspector), ceiling.authorities().stream().map(view -> view.authorityId()).collect(java.util.stream.Collectors.toSet()));
        var storedRefs = storedAuthorityReferences();
        assertEquals(7, storedRefs.size());
        assertEquals(Set.of("RIGHT_INSPECT", "RIGHT_MANAGE", "ROLE_INSPECTOR", "ROLE_MANAGER",
                "RIGHT_USER_READ", "RIGHT_VIEW", "ROLE_ASSOCIATE"), storedRefs.keySet());
        });
    }

    @Test
    void managerCannotGrantOrRevokeManager() {
        var target = users.get("target");
        assertThrows(PrivilegeEscalationException.class,
                () -> as("manager_a", () -> { security.grantPermission(new GrantPermissionCommand(
                        SubjectId.of(target), manager, client(1))); return null; }));
        admin(() -> assertFalse(permissionExists(target, manager, client(1))));

        PermissionView ownManagerPermission = adminGet(() -> permission(users.get("manager_a"), manager, client(1)));
        assertThrows(PrivilegeEscalationException.class,
                () -> as("manager_a", () -> { security.revokePermission(ownManagerPermission.id()); return null; }));
        admin(() -> assertTrue(permissionExists(users.get("manager_a"), manager, client(1))));

        PermissionView managerPermission = adminGet(() -> permission(users.get("manager_b"), manager, client(2)));
        assertThrows(AccessDeniedException.class,
                () -> as("manager_a", () -> { security.revokePermission(managerPermission.id()); return null; }));
        admin(() -> assertTrue(permissionExists(users.get("manager_b"), manager, client(2))));

    }

    /** Manager-Vergabegrenze muss Associate gegen die echte Bibliotheksautorisierung ausschliessen. */
    @Test
    void managerCannotGrantAssociate() {
        var target = users.get("target");
        assertThrows(PrivilegeEscalationException.class,
                () -> as("manager_a", () -> { security.grantPermission(new GrantPermissionCommand(
                        SubjectId.of(target), associate, client(1))); return null; }),
                "Manager darf Associate nicht vergeben");
        admin(() -> {
            assertFalse(permissionExists(target, associate, client(1)), "Manager must not grant Associate");
            grant("target", associate, client(1));
            assertTrue(permissionExists(target, associate, client(1)), "Administrator kann Associate vergeben");
        });
    }

    @Test
    void managerCannotGrantInspectorOnForeignClientAndInspectorGrantsNothing() {
        var target = users.get("target");
        assertThrows(AccessDeniedException.class,
                () -> as("manager_a", () -> { security.grantPermission(new GrantPermissionCommand(
                        SubjectId.of(target), inspector, client(2))); return null; }));
        admin(() -> assertFalse(permissionExists(target, inspector, client(2))));

        assertThrows(AccessDeniedException.class,
                () -> as("inspector", () -> { security.grantPermission(new GrantPermissionCommand(
                        SubjectId.of(target), inspector, client(1))); return null; }));
        admin(() -> assertFalse(permissionExists(target, inspector, client(1))));

        as("manager_a", () -> { security.grantPermission(new GrantPermissionCommand(
                SubjectId.of(target), inspector, client(1))); return null; });
        admin(() -> assertTrue(permissionExists(target, inspector, client(1))));
        PermissionView inspectorPermission = adminGet(() -> permission(target, inspector, client(1)));
        as("manager_a", () -> { security.revokePermission(inspectorPermission.id()); return null; });
        admin(() -> assertFalse(permissionExists(target, inspector, client(1))));
    }

    /** Real store, manager context without root right: VIEW enumeration and inspector grant; spike covered InMemory only. */
    @Test
    void managerListsClientAssociatesWithoutRootRight() {
        admin(() -> {
            grant("inspector", associate, client(1));
            grant("target", associate, client(1));
        });

        as("manager_a", () -> {
            assertThrows(de.oopexpert.checkit.domain.assignment.UserSelectionUnavailableException.class,
                    assignments::listUsernames);
            assertThrows(de.oopexpert.checkit.domain.assignment.UserSelectionUnavailableException.class,
                    () -> assignments.userExists("target"));
            assertEquals(List.of("inspector", "target"),
                    assignments.associates(1).stream().sorted().toList());
            assertEquals(AssignmentChange.CHANGED, assignments.assignInspector(1, "target"));
            assertTrue(security.getPermission(SubjectId.of(users.get("target")), inspector, client(1)).isPresent());
            assertTrue(security.getPermission(SubjectId.of(users.get("ordinary")), associate, client(1)).isEmpty());
            assertTrue(security.getPermission(SubjectId.of(users.get("ordinary")), manager, client(1)).isEmpty());
            return null;
        });
    }

    @Test
    void managerCannotGrantUnapprovedRoleOnClient() {
        var unscopedRole = adminGet(() -> security.createRole(new CreateRoleCommand("Unscoped Role"))).authorityId();
        var target = users.get("target");

        assertThrows(de.oopexpert.security.domain.model.exception.AuthorityNotAllowedForTypeException.class,
                () -> as("manager_a", () -> { security.grantPermission(new GrantPermissionCommand(
                        SubjectId.of(target), unscopedRole, client(1))); return null; }));
        admin(() -> assertFalse(permissionExists(target, unscopedRole, client(1))));
    }

    @Test
    void managerGrantWithoutCeilingIsFailOpenButBootstrapCeilingDenies() {
        var target = users.get("target");
        admin(this::removeManagerCeiling);
        as("manager_a", () -> { security.grantPermission(new GrantPermissionCommand(
                SubjectId.of(target), manager, client(1))); return null; });
        admin(() -> {
            assertTrue(permissionExists(target, manager, client(1)), "Gegenprobe: ohne grantable ist Manager-Vergabe moeglich");
            var managerPermission = permission(target, manager, client(1));
            security.revokePermission(managerPermission.id());
            clientAccess.ensureAuthorities();
        });

        assertThrows(PrivilegeEscalationException.class,
                () -> as("manager_a", () -> { security.grantPermission(new GrantPermissionCommand(
                        SubjectId.of(target), manager, client(1))); return null; }));
        admin(() -> assertFalse(permissionExists(target, manager, client(1))));
    }

    @Test
    void administratorHasNoClientRight() {
        as(ADMIN, () -> {
            UserId administrator = security.getUsers().stream().filter(user -> user.name().equals(ADMIN))
                    .findFirst().orElseThrow().id();
            assertFalse(security.hasPermission(SubjectId.of(administrator), inspectRight, client(1)));
            assertFalse(security.hasPermission(SubjectId.of(administrator), manageRight, client(1)));
            return null;
        });
    }

    @Test
    void normalUserReadsNoIdsFromLibraryAndAuthorityIdsRemainInApplicationReferences() {
        assertTrue(as("ordinary", () -> security.getRoles()).isEmpty());
        assertTrue(as("ordinary", () -> security.getRights()).isEmpty());
        var storedRefs = storedAuthorityReferences();
        assertEquals(7, storedRefs.size());
    }

    @Test
    void managerSeesOnlySelfInRootUserListWithoutReader() {
        as("manager_a", () -> {
            assertEquals(List.of("manager_a"), security.getUsers().stream().map(UserView::name).toList());
            assertThrows(de.oopexpert.checkit.domain.assignment.UserSelectionUnavailableException.class,
                    assignments::listUsernames);
            return null;
        });
    }

    @Test
    void repeatedRunChangesNothing() {
        admin(() -> {
            int userCount = security.getUsers().size();
            int rightCount = security.getRights().size();
            Set<AuthorityId> beforeCeiling = security.getGrantableAuthorities(CLIENT_TYPE).stream()
                    .filter(view -> view.holderRoleName().equals(MANAGER_ROLE)).findFirst().orElseThrow()
                    .authorities().stream().map(view -> view.authorityId()).collect(java.util.stream.Collectors.toSet());
            AuthorityId extraRight = security.createRight(new CreateRightCommand("CHECKIT_CLIENT_AUXILIARY")).authorityId();
            security.addRightToRole(new AddRightToRoleCommand(role(MANAGER_ROLE).id(), extraRight));
            security.setGrantableAuthorities(new SetGrantableAuthoritiesCommand(role(MANAGER_ROLE).id(), CLIENT_TYPE,
                    Set.of(inspector, associate)));
            AuthorityId extraAssociateRight = security.createRight(
                    new CreateRightCommand("CHECKIT_CLIENT_ASSOCIATE_AUXILIARY")).authorityId();
            security.addRightToRole(new AddRightToRoleCommand(role(ASSOCIATE_ROLE).id(), extraAssociateRight));
            AuthorityId extraAllowedRole = security.createRole(new CreateRoleCommand("Existing Client Role")).authorityId();
            var extendedAllowance = new java.util.LinkedHashSet<>(authorityIds(CLIENT_TYPE));
            extendedAllowance.add(extraAllowedRole);
            security.setAllowedAuthorities(new SetAllowedAuthoritiesCommand(CLIENT_TYPE, extendedAllowance));
            clientAccess.ensureAuthorities();
            assertEquals(userCount, security.getUsers().size());
            assertEquals(rightCount + 2, security.getRights().size());
            assertFalse(security.getRoles().stream().anyMatch(role -> role.name().equals("CheckIt User Directory Reader")));
            assertTrue(role(MANAGER_ROLE).containedRights().contains(extraRight), "Rolleninhalt wird ergaenzt statt ersetzt");
            assertEquals(Set.of(viewRight), role(ASSOCIATE_ROLE).containedRights(),
                    "Associate role is repaired to its one-right contract");
            assertTrue(authorityIds(CLIENT_TYPE).containsAll(Set.of(extraAllowedRole, manager, inspector, associate)),
                    "bestehende Allowlist wird ergaenzt statt ersetzt");
            assertEquals(beforeCeiling, security.getGrantableAuthorities(CLIENT_TYPE).stream()
                    .filter(view -> view.holderRoleName().equals(MANAGER_ROLE)).findFirst().orElseThrow()
                    .authorities().stream().map(view -> view.authorityId()).collect(java.util.stream.Collectors.toSet()));
            assertEquals(7, storedAuthorityReferences().size());
        });
    }

    @Test
    void inspectorNeedsInspectAndViewWhileManagerAndAssociateRolesRemainDistinct() {
        as("inspector", () -> {
            assertTrue(clientAccess.myClientRoles().isEmpty(),
                    "Pruefer ohne ausdrueckliches Sicht-Recht erscheint an keinem Mandanten");
            assertFalse(clientAccess.canInspect(1), "Pruefer ohne Sicht-Recht kann nicht pruefen");
            return null;
        });

        admin(() -> {
            grant("inspector", associate, client(1));
            grant("inspector", associate, client(2));
        });
        as("inspector", () -> {
            assertEquals(Map.of(1L, ClientRole.INSPECTOR, 2L, ClientRole.INSPECTOR), clientAccess.myClientRoles());
            assertTrue(clientAccess.canInspect(1), "Pruefer mit INSPECT und VIEW kann pruefen");
            return null;
        });
        as("manager_a", () -> {
            assertEquals(Map.of(1L, ClientRole.MANAGER), clientAccess.myClientRoles());
            assertTrue(clientAccess.canInspect(1), "Manager hat INSPECT und VIEW ueber Rollenkomposition");
            return null;
        });
        admin(() -> grant("target", associate, client(1)));
        as("target", () -> {
            assertEquals(Map.of(1L, ClientRole.ASSOCIATE), clientAccess.myClientRoles());
            assertFalse(clientAccess.canInspect(1), "reiner Zugehoeriger hat kein Pruefrecht");
            return null;
        });
    }

    @Test
    void bootstrapRemovesViewFromDirtyInspectorRole() {
        admin(() -> {
            security.addRightToRole(new AddRightToRoleCommand(role(INSPECTOR_ROLE).id(), viewRight));
            assertTrue(role(INSPECTOR_ROLE).containedRights().contains(viewRight), "Fixture ist absichtlich verschmutzt");
            clientAccess.ensureAuthorities();
            assertEquals(Set.of(inspectRight), role(INSPECTOR_ROLE).containedRights(),
                    "Bootstrap stellt Inspector ohne VIEW wieder her");
        });
    }

    @Test
    void abortAtEachBootstrapCheckpointFailsClosedAndRetryCompletes() {
        List<String> checkpoints = List.of("rights", "roles", "manager_ceiling_ready", "role_contents",
                "client_allowance", "associate_migration", "reader_permissions_revoked",
                "reader_allowance_removed", "reader_role_deleted", "before_references");
        for (String checkpoint : checkpoints) {
            clearAuthorityReferencesForTest();
            prepareLegacyBootstrapFixture();
            Map<String, AuthorityReference> legacy = storedAuthorityReferences();
            admin(() -> {
                assertTrue(permissionExists(users.get("manager_a"), legacyReaderRole, root));
                assertTrue(authorityIds(SecuritySystem.class.getName()).contains(legacyReaderRole));
                assertTrue(authorityIds(SecuritySystem.class.getName()).contains(userRead));
            });
            failNextBootstrapStep(checkpoint);
            elevated = true;
            try {
                as(ADMIN, () -> {
                    assertThrows(de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException.class,
                            service::ensureAuthorities, "checkpoint=" + checkpoint);
                    return null;
                });
            } finally {
                elevated = false;
            }
            assertEquals(legacy, storedAuthorityReferences(), "Legacy bleibt bis zum Abschluss bestehen: " + checkpoint);
            if (checkpoint.equals("manager_ceiling_ready")) {
                admin(() -> assertEquals(Set.of(inspector), managerCeiling(),
                        "Obergrenze bleibt auch nach Abbruch am Ceiling-Checkpoint gesetzt"));
            }
            as("manager_a", () -> {
                assertFalse(service.canManage(1), "canManage fail-closed: " + checkpoint);
                assertFalse(service.canInspect(1), "canInspect fail-closed: " + checkpoint);
                 assertTrue(service.myClientRoles().isEmpty(), "Mandantenliste fail-closed: " + checkpoint);
                return null;
            });
            elevated = true;
            try {
                as(ADMIN, () -> { service.ensureAuthorities(); return null; });
            } finally {
                elevated = false;
            }
            assertEquals(7, storedAuthorityReferences().size(), "Wiederanlauf: " + checkpoint);
            admin(this::readAuthorityReferences);
            as("manager_a", () -> {
                assertTrue(service.canManage(1));
                assertTrue(service.canInspect(1));
                 assertEquals(Map.of(1L, de.oopexpert.checkit.domain.client.ClientRole.MANAGER), service.myClientRoles());
                return null;
            });
        }
    }

    /** Real store risk: role deletion, root allowance and direct grants are persistent and were only spiked InMemory. */
    @Test
    void readerRoleDecommissionIsOrderedIdempotentAndRestartable() {
        prepareLegacyBootstrapFixture();
        Map<String, AuthorityReference> legacy = storedAuthorityReferences();
        failNextBootstrapStep("reader_permissions_revoked");
        elevated = true;
        try {
            assertThrows(de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException.class,
                    () -> as(ADMIN, () -> { clientAccess.ensureAuthorities(); return null; }));
        } finally {
            elevated = false;
        }
        assertEquals(legacy, storedAuthorityReferences(), "Referenzen bleiben bis zum vollstaendigen Abschluss im Legacy-Zustand");
        admin(() -> {
            assertFalse(permissionExists(users.get("manager_a"), legacyReaderRole, root), "Schritt 1 ist abgeschlossen");
            assertFalse(role(MANAGER_ROLE).containedRights().contains(legacyReaderRole));
            assertTrue(authorityIds(SecuritySystem.class.getName()).contains(legacyReaderRole));
        });

        failNextBootstrapStep("reader_allowance_removed");
        elevated = true;
        try {
            assertThrows(de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException.class,
                    () -> as(ADMIN, () -> { clientAccess.ensureAuthorities(); return null; }));
        } finally {
            elevated = false;
        }
        assertEquals(legacy, storedAuthorityReferences());
        admin(() -> {
            assertFalse(permissionExists(users.get("manager_a"), legacyReaderRole, root));
            assertFalse(role(MANAGER_ROLE).containedRights().contains(legacyReaderRole));
            assertFalse(authorityIds(SecuritySystem.class.getName()).contains(legacyReaderRole));
        });

        failNextBootstrapStep("reader_role_deleted");
        elevated = true;
        try {
            assertThrows(de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException.class,
                    () -> as(ADMIN, () -> { clientAccess.ensureAuthorities(); return null; }));
        } finally {
            elevated = false;
        }
        assertEquals(legacy, storedAuthorityReferences());
        admin(() -> assertFalse(security.getRoles().stream().anyMatch(role -> role.name().equals("CheckIt User Directory Reader"))));
        as("manager_a", () -> {
            assertTrue(clientAccess.canManage(1), "Manager bleibt trotz geloeschter Reader-Rolle berechtigt");
            assertEquals(Map.of(1L, ClientRole.MANAGER), clientAccess.myClientRoles(),
                    "Mandantenrolle bleibt trotz Legacy-Referenzen sichtbar");
            return null;
        });

        elevated = true;
        try {
            as(ADMIN, () -> { clientAccess.ensureAuthorities(); return null; });
        } finally {
            elevated = false;
        }
        assertEquals(7, storedAuthorityReferences().size());
        assertFalse(storedAuthorityReferences().containsKey("ROLE_USER_DIRECTORY_READER"));
        admin(() -> {
            assertFalse(security.getRoles().stream().anyMatch(role -> role.name().equals("CheckIt User Directory Reader")));
            assertFalse(authorityIds(SecuritySystem.class.getName()).contains(legacyReaderRole));
            assertTrue(authorityIds(SecuritySystem.class.getName()).contains(action(SecurityAction.USER_READ)));
            assertTrue(authorityIds(SecuritySystem.class.getName()).contains(action(SecurityAction.PERMISSION_GRANT)));
            assertEquals(Set.of(action(SecurityAction.USER_READ), action(SecurityAction.PERMISSION_GRANT),
                    security.getRoles().stream().filter(role -> role.name().equals("Security Administrator"))
                            .findFirst().orElseThrow().authorityId()), authorityIds(SecuritySystem.class.getName()));
        });
        as("manager_a", () -> {
            assertEquals(List.of("manager_a"), security.getUsers().stream().map(UserView::name).toList());
            return null;
        });
        int rolesAfterRetirement = as(ADMIN, () -> security.getRoles().size());
        elevated = true;
        try {
            as(ADMIN, () -> { clientAccess.ensureAuthorities(); return null; });
        } finally {
            elevated = false;
        }
        assertEquals(rolesAfterRetirement, as(ADMIN, () -> security.getRoles().size()));
        assertEquals(7, storedAuthorityReferences().size());
    }

    private Map<String, AuthorityReference> legacyReferences(Map<String, AuthorityReference> references) {
        Map<String, AuthorityReference> legacy = new LinkedHashMap<>(references);
        legacy.remove("RIGHT_VIEW");
        legacy.remove("ROLE_ASSOCIATE");
        legacy.put("ROLE_USER_DIRECTORY_READER", new AuthorityReference("ROLE", legacyReaderRole.value()));
        return Map.copyOf(legacy);
    }

    private void installLegacyReferences(Map<String, AuthorityReference> references) {
        admin(() -> {
            var actualLegacy = new LinkedHashMap<>(references);
            actualLegacy.put("RIGHT_USER_READ", references.get("RIGHT_USER_READ"));
            replaceAuthorityReferencesForTest(actualLegacy);
        });
    }

    @Test
    void removesOfManagerCeilingAndClientAllowanceAreRepairedDespiteCompleteReferences() {
        admin(() -> {
            security.clearGrantableAuthorities(new de.oopexpert.security.ports.inbound.command.ClearGrantableAuthoritiesCommand(
                    role(MANAGER_ROLE).id(), CLIENT_TYPE));
            security.setAllowedAuthorities(new SetAllowedAuthoritiesCommand(CLIENT_TYPE, Set.of(inspector)));
            security.removeRightFromRole(new de.oopexpert.security.ports.inbound.command.RemoveRightFromRoleCommand(
                    role(MANAGER_ROLE).id(), AuthorityId.of(manageRight.asRightId())));
            clientAccess.ensureAuthorities();
            assertTrue(authorityIds(CLIENT_TYPE).containsAll(Set.of(manager, inspector)));
            assertTrue(role(MANAGER_ROLE).containedRights().contains(manageRight));
            assertEquals(Set.of(inspector), security.getGrantableAuthorities(CLIENT_TYPE).stream()
                    .filter(view -> view.holderRoleName().equals(MANAGER_ROLE)).findFirst().orElseThrow()
                    .authorities().stream().map(view -> view.authorityId()).collect(java.util.stream.Collectors.toSet()));
        });
    }

    protected void clearAuthorityReferencesForTest() { testReferences = Map.of(); }
    protected void replaceAuthorityReferencesForTest(Map<String, AuthorityReference> values) {
        authorityRefPort.complete(values);
    }
    protected void afterTestFixturesClosed() { }

    @Test
    void restartRunReusesExisting() {
        org.junit.jupiter.api.Assumptions.assumeTrue(supportsRestart(), "nur PostgreSQL-Assembly-Neustart");
        security.logout();
        librarySecurity = createLibrarySecurity(securityConfig());
        security = librarySecurity.useCase();
        root = librarySecurity.rootTarget();
        login(ADMIN);
        clientAccess = createClientAccess(librarySecurity, authorityRefPort);
        clientAccess.ensureAuthorities();
        readAuthorityReferences();
        assertFalse(security.getRoles().stream().anyMatch(role -> role.name().equals("CheckIt User Directory Reader")));
        assertEquals(Set.of(inspector), security.getGrantableAuthorities(CLIENT_TYPE).stream()
                .filter(view -> view.holderRoleName().equals(MANAGER_ROLE)).findFirst().orElseThrow()
                .authorities().stream().map(view -> view.authorityId()).collect(java.util.stream.Collectors.toSet()));
        clearAuthorityReferences();
        assertTrue(storedAuthorityReferences().isEmpty());
        clientAccess.ensureAuthorities();
        readAuthorityReferences();
        assertEquals(7, storedAuthorityReferences().size());
    }

    @Test
    void associateMigrationFromLegacyStateIsIdempotentAndKeepsLegacyAccess() {
        createLegacyReaderState();
        Map<String, AuthorityReference> current = storedAuthorityReferences();
        Map<String, AuthorityReference> legacy = legacyReferences(current);
        assertEquals(6, legacy.size(), "Legacyzustand besteht exakt aus den sechs Vorversionsreferenzen");
        admin(() -> {
            security.removeRightFromRole(new de.oopexpert.security.ports.inbound.command.RemoveRightFromRoleCommand(
                    role(MANAGER_ROLE).id(), associate));
            security.setAllowedAuthorities(new SetAllowedAuthoritiesCommand(CLIENT_TYPE, Set.of(inspector, manager)));
        });
        installLegacyReferences(legacy);

        as("inspector", () -> {
            assertEquals(Map.of(1L, ClientRole.INSPECTOR, 2L, ClientRole.INSPECTOR), clientAccess.myClientRoles(),
                    "Prüfer sieht Mandant A und B schon im unveränderten Legacy-Modus");
            assertTrue(clientAccess.canInspect(1));
            assertTrue(clientAccess.canInspect(2));
            assertFalse(clientAccess.canManage(1));
            return null;
        });

        int migrationsBefore = associateMigrationRuns;
        elevated = true;
        try {
            assertDoesNotThrow(() -> as(ADMIN, () -> { clientAccess.ensureAuthorities(); return null; }),
                    "Bestandsmigration muss nach der Client-Allowlist laufen und pruefer migrieren koennen");
        } finally {
            elevated = false;
        }
        assertEquals(migrationsBefore + 1, associateMigrationRuns,
                "Migration läuft genau einmal, solange nur Legacy-Referenzen vollständig sind");

        admin(() -> {
            assertTrue(permissionExists(users.get("inspector"), associate, client(1)),
                    "Prüfer hat explizite Zugehörigkeit zu Mandant A");
            assertTrue(permissionExists(users.get("inspector"), associate, client(2)),
                    "Prüfer hat explizite Zugehörigkeit zu Mandant B");
            assertTrue(permissionExists(users.get("inspector_second"), associate, client(1)),
                    "zweiter Prüfer hat explizite Zugehörigkeit");
            assertFalse(permissionExists(users.get("manager_a"), associate, client(1)),
                    "Manager erhält keine ausdrückliche Zugehörigkeit");
            assertFalse(permissionExists(users.get("administrator_inspector"), associate, client(2)),
                    "Administrator erhält keine Zugehörigkeit");
            UserId securityAdministrator = security.getUsers().stream().filter(user -> user.name().equals(ADMIN))
                    .findFirst().orElseThrow().id();
            assertFalse(permissionExists(securityAdministrator, associate, client(2)),
                    "security_admin erhält trotz Prüferrecht keine Zugehörigkeit");
        });
        as("inspector", () -> {
            assertEquals(Map.of(1L, ClientRole.INSPECTOR, 2L, ClientRole.INSPECTOR),
                    clientAccess.myClientRoles(), "Prüfer sieht beide migrierten Mandanten auch nach dem Bootstrap");
            return null;
        });
        as("manager_a", () -> {
            assertEquals(Map.of(1L, ClientRole.MANAGER), clientAccess.myClientRoles(),
                    "Manager behält seine Mandantenrolle nach dem Bootstrap");
            return null;
        });
        as("inspector", () -> {
            assertEquals(Map.of(1L, ClientRole.INSPECTOR, 2L, ClientRole.INSPECTOR),
                    clientAccess.myClientRoles(), "Prüferzugriff bleibt während Übergang erhalten");
            return null;
        });

        elevated = true;
        try {
            as(ADMIN, () -> { clientAccess.ensureAuthorities(); return null; });
        } finally {
            elevated = false;
        }
        assertEquals(migrationsBefore + 1, associateMigrationRuns,
                "vollständige aktuelle Referenzen überspringen die Bestandsmigration");
        admin(() -> {
            assertTrue(permissionExists(users.get("inspector"), associate, client(1)));
            assertTrue(permissionExists(users.get("inspector"), associate, client(2)));
        });
        assertEquals(7, storedAuthorityReferences().size());

        Map<String, AuthorityReference> referencesAfterMigration = storedAuthorityReferences();
        Map<String, AuthorityReference> legacyReferences = legacyReferences(referencesAfterMigration);
        admin(() -> {
            for (String username : List.of("inspector", "inspector_second")) {
                for (long clientId : List.of(1L, 2L)) {
                    security.getPermission(SubjectId.of(users.get(username)), associate, client(clientId))
                            .ifPresent(permission -> security.revokePermission(permission.id()));
                }
            }
        });
        replaceAuthorityReferencesForTest(legacyReferences);
        failOnMigrationGrant(2);
        elevated = true;
        try {
            as(ADMIN, () -> assertThrows(de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException.class,
                    clientAccess::ensureAuthorities));
        } finally {
            elevated = false;
        }
        assertEquals(6, storedAuthorityReferences().size());
        assertEquals(legacyReferences, storedAuthorityReferences(),
                "Fehler vor dem Referenzschritt lässt den vollständigen Legacy-Zustand bestehen");
        admin(() -> assertEquals(2, countAssociatePermissions(),
                "bereits vergebene Zugehörigkeit bleibt bestehen; weitere Vergaben fehlen noch"));
        as("inspector", () -> {
            assertEquals(Map.of(1L, ClientRole.INSPECTOR, 2L, ClientRole.INSPECTOR),
                    clientAccess.myClientRoles(), "Prüfer sieht beide Mandanten im Übergangsmodus nach Teilausfall");
            assertTrue(clientAccess.canInspect(1));
            assertTrue(clientAccess.canInspect(2));
            return null;
        });
        elevated = true;
        try {
            as(ADMIN, () -> { clientAccess.ensureAuthorities(); return null; });
        } finally {
            elevated = false;
        }
        admin(() -> {
            assertEquals(3, countAssociatePermissions(), "Wiederholung ergänzt nur die fehlenden Zugehörigkeiten");
            assertFalse(permissionExists(users.get("manager_a"), associate, client(1)));
            assertFalse(permissionExists(users.get("administrator_inspector"), associate, client(2)));
        });
        assertEquals(7, storedAuthorityReferences().size());
    }

    private int countAssociatePermissions() {
        return List.of("inspector", "inspector_second").stream()
                .mapToInt(username -> List.of(1L, 2L).stream()
                        .mapToInt(clientId -> permissionExists(users.get(username), associate, client(clientId)) ? 1 : 0)
                        .sum())
                .sum();
    }

    protected void clearAuthorityReferences() {
        throw new UnsupportedOperationException("only PostgreSQL verifies missing persisted references after restart");
    }

    private void registerClients() {
        clients.values().forEach(client -> security.registerSecuredObject(
                new de.oopexpert.security.ports.inbound.command.RegisterSecuredObjectCommand(client)));
    }

    private RoleView role(String name) {
        return security.getRoles().stream().filter(role -> role.name().equals(name)).findFirst().orElseThrow();
    }

    private AuthorityId findRight(String name) {
        return security.getRights().stream().filter(right -> right.name().equals(name)).findFirst().orElseThrow().authorityId();
    }

    private AuthorityId action(SecurityAction action) { return findRight(action.rightName()); }

    private Set<AuthorityId> authorityIds(String type) {
        return security.getAllowedAuthorities(type).stream().map(view -> view.authorityId()).collect(java.util.stream.Collectors.toSet());
    }

    private Set<AuthorityId> managerCeiling() {
        return security.getGrantableAuthorities(CLIENT_TYPE).stream()
                .filter(view -> view.holderRoleName().equals(MANAGER_ROLE)).findFirst().orElseThrow()
                .authorities().stream().map(view -> view.authorityId()).collect(java.util.stream.Collectors.toSet());
    }

    private SecuredObjectId client(long id) { return SecuredObjectId.of(clients.get(id)); }

    private void readAuthorityReferences() {
        Map<String, AuthorityReference> refs = storedAuthorityReferences();
        inspectRight = authority(refs, "RIGHT_INSPECT");
        manageRight = authority(refs, "RIGHT_MANAGE");
        viewRight = authority(refs, "RIGHT_VIEW");
        inspector = authority(refs, "ROLE_INSPECTOR");
        manager = authority(refs, "ROLE_MANAGER");
        associate = authority(refs, "ROLE_ASSOCIATE");
        managerRoleId = role(MANAGER_ROLE).id();
        inspectRightId = security.getRights().stream().filter(right -> right.name().equals(INSPECT_RIGHT))
                .findFirst().orElseThrow().id();
    }

    private static AuthorityId authority(Map<String, AuthorityReference> refs, String key) {
        AuthorityReference ref = refs.get(key);
        return new AuthorityId(de.oopexpert.security.domain.model.ids.AuthorityType.valueOf(ref.type()), ref.id());
    }

    private LibrarySecurity createLibrarySecurity(SecurityConfig config) {
        var library = new LibrarySecurity(new DataSourcePort() {
            @Override public javax.sql.DataSource dataSource() { return null; }
        }, new de.oopexpert.checkit.ClientExistencePort() {
            @Override public boolean exists(long clientId) { return clients.containsKey(clientId); }
            @Override public List<Long> allIds() { return List.copyOf(clients.keySet()); }
        }, new Settings());
        library.initialize(config);
        return library;
    }

    protected final AuthorityId roleAuthority(String symbolicName) {
        return authority(storedAuthorityReferences(), symbolicName);
    }

    protected final SecurityUseCase currentSecurity() { return security; }
    protected final SecurityUseCase currentAdminSecurity() { return security; }

    protected final LibrarySecurity currentLibrarySecurity() { return librarySecurity; }

    @Test
    void ensureRegisteredIsIdempotentAndRepairsUnregisteredClient() {
        admin(() -> {
            clientAccess.ensureRegistered(1);
            clientAccess.ensureRegistered(1);
            clientAccess.unregisterClient(1);
            clientAccess.ensureRegistered(1);

            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.assignManager(1, "target"));
            assertEquals(List.of("target"), assignments.managers(1));
            assertTrue(security.hasPermission(SubjectId.of(users.get("target")), manageRight, client(1)),
                    "Administrator can observe the manager grant after client re-registration");
        });
    }

    @Test
    void ensureUnregisteredIsIdempotentAndStillTranslatesAuthorizationFailures() {
        admin(() -> {
            grant("target", associate, client(1));
            grant("target", inspector, client(1));
            clientAccess.ensureUnregistered(1);
            assertTrue(assignments.viewRightHolders(1).isEmpty());
            assertTrue(assignments.inspectors(1).isEmpty());
            clientAccess.ensureUnregistered(1);
            assertTrue(assignments.managers(1).isEmpty());
            clientAccess.ensureRegistered(1);
            assertTrue(assignments.viewRightHolders(1).isEmpty());
            assertTrue(assignments.inspectors(1).isEmpty());
            assertEquals(de.oopexpert.checkit.domain.assignment.AssignmentChange.CHANGED,
                    assignments.assignManager(1, "target"));
        });
        assertThrows(de.oopexpert.checkit.domain.identity.AccessDeniedException.class,
                () -> as("manager_a", () -> { clientAccess.ensureUnregistered(1); return null; }));
    }

    @Test
    void myClientRolesUseManageAndInspectRightsAndFailClosedWithoutReferences() {
        as("manager_a", () -> {
            assertEquals(Map.of(1L, de.oopexpert.checkit.domain.client.ClientRole.MANAGER), clientAccess.myClientRoles());
            return null;
        });
        as("inspector", () -> {
            assertTrue(clientAccess.myClientRoles().isEmpty(), "Pruefer ohne VIEW ist im strengen Modus unsichtbar");
            assertFalse(clientAccess.canInspect(1), "canInspect verlangt VIEW im strengen Modus");
            return null;
        });
        admin(() -> {
            grant("inspector", associate, client(1));
            grant("inspector", associate, client(2));
        });
        as("inspector", () -> {
            assertEquals(Map.of(1L, de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR, 2L,
                    de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR), clientAccess.myClientRoles());
            assertTrue(clientAccess.canInspect(1));
            assertTrue(clientAccess.canInspect(2));
            return null;
        });
        admin(() -> grant("target", associate, client(1)));
        as("target", () -> {
            assertEquals(Map.of(1L, de.oopexpert.checkit.domain.client.ClientRole.ASSOCIATE), clientAccess.myClientRoles());
            return null;
        });
        admin(() -> grant("inspector", associate, client(1)));
        as("inspector", () -> {
            assertEquals(Map.of(1L, de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR, 2L,
                            de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR),
                    clientAccess.myClientRoles(), "INSPECT hat Vorrang vor VIEW/ASSOCIATE");
            return null;
        });
        admin(() -> grant("inspector", manager, client(1)));
        as("inspector", () -> {
            assertEquals(Map.of(1L, de.oopexpert.checkit.domain.client.ClientRole.MANAGER, 2L,
                    de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR), clientAccess.myClientRoles());
            return null;
        });
        Map<String, AuthorityReference> current = storedAuthorityReferences();
        elevated = true;
        try {
            as(ADMIN, () -> { createLegacyReaderState(); return null; });
        } finally {
            elevated = false;
        }
        legacyReaderRole = adminGet(() -> security.getRoles().stream()
                .filter(item -> item.name().equals("CheckIt User Directory Reader"))
                .findFirst().orElseThrow().authorityId());
        replaceAuthorityReferencesForTest(legacyReferences(current));
        as("manager_a", () -> {
            assertEquals(Map.of(1L, ClientRole.MANAGER), clientAccess.myClientRoles(),
                    "exakter Legacy-Zustand nutzt Vorversionsverhalten");
            assertTrue(clientAccess.canManage(1));
            assertTrue(clientAccess.canInspect(1), "Manager hat im Legacy-Modus ebenfalls Prüfrecht");
            return null;
        });
        as("inspector", () -> {
            assertEquals(Map.of(1L, ClientRole.MANAGER, 2L, ClientRole.INSPECTOR),
                    clientAccess.myClientRoles(), "Vorversionsrollen Vorrang: Manager vor Prüfer");
            assertTrue(clientAccess.canInspect(1));
            assertTrue(clientAccess.canInspect(2));
            return null;
        });
        replaceAuthorityReferencesForTest(Map.of("RIGHT_VIEW", current.get("RIGHT_VIEW"),
                "ROLE_USER_DIRECTORY_READER", new AuthorityReference("ROLE", legacyReaderRole.value()),
                "RIGHT_USER_READ", current.get("RIGHT_USER_READ"),
                "RIGHT_INSPECT", current.get("RIGHT_INSPECT"),
                "RIGHT_MANAGE", current.get("RIGHT_MANAGE"),
                "ROLE_INSPECTOR", current.get("ROLE_INSPECTOR"),
                "ROLE_MANAGER", current.get("ROLE_MANAGER"),
                "ROLE_ASSOCIATE", current.get("ROLE_ASSOCIATE"),
                "RIGHT_USER_READ_CLONE", new AuthorityReference("RIGHT", current.get("RIGHT_USER_READ").id())));
        as("manager_a", () -> {
            assertTrue(clientAccess.myClientRoles().isEmpty(), "teilweise Referenzen bleiben fail-closed");
            return null;
        });
        clearAuthorityReferencesForTest();
        as("manager_a", () -> {
            assertTrue(clientAccess.myClientRoles().isEmpty());
            return null;
        });
    }

    protected void grant(String username, AuthorityId authority, SecuredObjectId target) {
        security.grantPermission(new GrantPermissionCommand(SubjectId.of(users.get(username)), authority, target));
    }

    private PermissionView permission(UserId user, AuthorityId authority, SecuredObjectId target) {
        return security.getPermission(SubjectId.of(user), authority, target).orElseThrow();
    }

    private boolean permissionExists(UserId user, AuthorityId authority, SecuredObjectId target) {
        return security.getPermission(SubjectId.of(user), authority, target).isPresent();
    }

    private void login(String username) { security.login(new LoginCommand(username, username.equals(ADMIN) ? PASSWORD : USER_PASSWORD)); }

    protected void admin(Runnable action) { as(ADMIN, () -> { action.run(); return null; }); }

    private <T> T adminGet(Supplier<T> action) { return as(ADMIN, action); }

    protected <T> T as(String username, Supplier<T> action) {
        login(username);
        try {
            return action.get();
        } finally {
            security.logout();
        }
    }

}
