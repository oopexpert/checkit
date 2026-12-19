package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import de.oopexpert.checkit.domain.client.AuthorityReference;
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
    static final String READER_ROLE = "CheckIt User Directory Reader";
    static final String READER_REFERENCE = "ROLE_USER_DIRECTORY_READER";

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
    private AuthorityId reader;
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
                }) {
            @Override
            protected void bootstrapStepCompleted(String step) {
                RuntimeException injected = failStep != null && failStep.equals(step)
                        ? new IllegalStateException("injected bootstrap step failure") : failAtStep(step);
                if (failStep != null && failStep.equals(step)) failStep = null;
                if (injected != null) throw injected;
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

    protected void failNextBootstrapStep(String step) { failStep = step; }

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
        for (String username : List.of("manager_a", "manager_b", "inspector", "reader", "ordinary", "target")) {
            users.put(username, security.createUser(new CreateUserCommand(username, USER_PASSWORD)).id());
        }
        registerClients();
        clientAccess.ensureAuthorities();
        readAuthorityReferences();
        grant("manager_a", manager, client(1));
        grant("manager_b", manager, client(2));
        grant("inspector", inspector, client(1));
        grant("reader", reader, root);
        security.logout();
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
            assertTrue(security.getRights().stream().anyMatch(right -> right.name().equals(INSPECT_RIGHT)));
            assertTrue(security.getRights().stream().anyMatch(right -> right.name().equals(MANAGE_RIGHT)));
            assertTrue(security.getRights().stream().anyMatch(right -> right.name().equals(VIEW_RIGHT)));
            RoleView inspectorRole = role(INSPECTOR_ROLE);
            RoleView managerRole = role(MANAGER_ROLE);
            RoleView associateRole = role(ASSOCIATE_ROLE);
            RoleView readerRole = role(READER_ROLE);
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
            assertEquals(Set.of(action(SecurityAction.USER_READ)), readerRole.containedRights());
            assertEquals(Set.of(manager, inspector, associate), authorityIds(CLIENT_TYPE));
            assertTrue(authorityIds(SecuritySystem.class.getName()).contains(reader));
            var ceiling = security.getGrantableAuthorities(CLIENT_TYPE).stream()
                    .filter(view -> view.holderRoleId().equals(managerRole.id())).findFirst().orElseThrow();
            assertEquals(Set.of(inspector), ceiling.authorities().stream().map(view -> view.authorityId()).collect(java.util.stream.Collectors.toSet()));
        var storedRefs = storedAuthorityReferences();
        assertEquals(8, storedRefs.size());
        assertEquals(Set.of("RIGHT_INSPECT", "RIGHT_MANAGE", "ROLE_INSPECTOR", "ROLE_MANAGER", READER_REFERENCE,
                "RIGHT_USER_READ", "RIGHT_VIEW", "ROLE_ASSOCIATE"), storedRefs.keySet());
        });
    }

    @Test
    void createsUserDirectoryReaderRoleWithRootAllowance() {
        admin(() -> {
            assertEquals(Set.of(action(SecurityAction.USER_READ)), role(READER_ROLE).containedRights());
            assertTrue(authorityIds(SecuritySystem.class.getName()).contains(reader));
            assertTrue(authorityIds(SecuritySystem.class.getName()).contains(
                    security.getRoles().stream().filter(item -> item.name().equals("Security Administrator"))
                            .findFirst().orElseThrow().authorityId()));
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
        assertEquals(8, storedRefs.size());
        assertEquals("ROLE", storedRefs.get(READER_REFERENCE).type());
        assertEquals(reader.value(), storedRefs.get(READER_REFERENCE).id());
    }

    @Test
    void readerReadsAllUsersButCannotManageUsersAuthoritiesOrClientRights() {
        var protectedGroup = adminGet(() -> security.createGroup(
                new de.oopexpert.security.ports.inbound.command.CreateGroupCommand("protected_group")));
        admin(() -> security.addMember(new de.oopexpert.security.ports.inbound.command.AddMemberCommand(
                protectedGroup.id(), SubjectId.of(users.get("target")))));
        var protectedGroupId = protectedGroup.id();
        admin(() -> grant("reader", reader, root));
        var target = users.get("target");
        admin(() -> grant("manager_a", reader, root));
        PermissionView managerReaderPermission = adminGet(() -> permission(users.get("manager_a"), reader, root));
        as("reader", () -> {
            assertTrue(security.getUsers().stream().map(UserView::name).toList().containsAll(
                    List.of(ADMIN, "manager_a", "manager_b", "inspector", "ordinary", "target")));
            assertTrue(security.getUser(users.get("manager_b")).isPresent());
            assertTrue(security.getRoles().isEmpty());
            assertTrue(security.getRights().isEmpty());
            assertThrows(AccessDeniedException.class, () -> security.grantPermission(new GrantPermissionCommand(
                    SubjectId.of(users.get("ordinary")), reader, root)));
            assertThrows(AccessDeniedException.class, () -> security.grantPermission(new GrantPermissionCommand(
                    SubjectId.of(users.get("ordinary")), inspector, client(1))));
            assertThrows(AccessDeniedException.class, () -> security.getUsersWithAuthority(inspector, client(1)));
            assertThrows(AccessDeniedException.class, () -> security.getPermissions(SubjectId.of(users.get("manager_a"))));
            assertThrows(AccessDeniedException.class, () -> security.getPermission(
                    SubjectId.of(users.get("manager_a")), manager, client(1)));
            assertThrows(AccessDeniedException.class, () -> security.getPermittedSecuredObjects(
                    SubjectId.of(users.get("manager_a")), manageRight, ClientSecuredObject.class));
            assertThrows(AccessDeniedException.class, () -> security.hasPermission(
                    SubjectId.of(users.get("manager_a")), manageRight, client(1)));
            assertThrows(AccessDeniedException.class, () -> security.getAllowedAuthorities(SecuritySystem.class.getName()));
            assertThrows(AccessDeniedException.class, () -> security.createUser(new CreateUserCommand("reader_new", USER_PASSWORD)));
            assertThrows(AccessDeniedException.class, () -> security.updateUser(new UpdateUserCommand(
                    users.get("ordinary"), "ordinary_changed", USER_PASSWORD)));
            assertThrows(AccessDeniedException.class, () -> security.deleteUser(users.get("ordinary")));
            assertThrows(AccessDeniedException.class, () -> security.createGroup(new de.oopexpert.security.ports.inbound.command.CreateGroupCommand("reader_group")));
            assertThrows(AccessDeniedException.class, () -> security.addMember(
                    new de.oopexpert.security.ports.inbound.command.AddMemberCommand(protectedGroupId, SubjectId.of(target))));
            assertThrows(AccessDeniedException.class, () -> security.removeMember(
                    new de.oopexpert.security.ports.inbound.command.RemoveMemberCommand(protectedGroupId, SubjectId.of(target))));
            assertThrows(AccessDeniedException.class, () -> security.renameGroup(
                    new de.oopexpert.security.ports.inbound.command.RenameGroupCommand(protectedGroupId, "renamed_group")));
            assertThrows(AccessDeniedException.class, () -> security.deleteGroup(
                    new de.oopexpert.security.ports.inbound.command.DeleteGroupCommand(protectedGroupId)));
            assertTrue(security.getGroups().isEmpty());
            assertThrows(AccessDeniedException.class, () -> security.createRole(new CreateRoleCommand("reader_role")));
            assertThrows(AccessDeniedException.class, () -> security.createRight(new CreateRightCommand("reader_right")));
            assertThrows(AccessDeniedException.class, () -> security.revokePermission(managerReaderPermission.id()));
            assertThrows(AccessDeniedException.class, () -> security.removeRightFromRole(
                    new de.oopexpert.security.ports.inbound.command.RemoveRightFromRoleCommand(managerRoleId,
                            AuthorityId.of(manageRight.asRightId()))));
            assertThrows(AccessDeniedException.class, () -> security.setGrantableAuthorities(
                    new SetGrantableAuthoritiesCommand(managerRoleId, CLIENT_TYPE, Set.of(inspector))));
            assertThrows(AccessDeniedException.class, () -> security.clearGrantableAuthorities(
                    new de.oopexpert.security.ports.inbound.command.ClearGrantableAuthoritiesCommand(managerRoleId, CLIENT_TYPE)));
            assertThrows(AccessDeniedException.class, () -> security.renameRole(new de.oopexpert.security.ports.inbound.command.RenameRoleCommand(
                    managerRoleId, "renamed_manager")));
            assertThrows(AccessDeniedException.class, () -> security.renameRight(new de.oopexpert.security.ports.inbound.command.RenameRightCommand(
                    inspectRightId, "renamed_inspect")));
            assertThrows(AccessDeniedException.class, () -> security.deleteRole(new de.oopexpert.security.ports.inbound.command.DeleteRoleCommand(
                    managerRoleId)));
            assertThrows(AccessDeniedException.class, () -> security.deleteRight(new de.oopexpert.security.ports.inbound.command.DeleteRightCommand(
                    inspectRightId)));
            assertThrows(AccessDeniedException.class, () -> security.setAllowedAuthorities(
                    new SetAllowedAuthoritiesCommand(SecuritySystem.class.getName(), Set.of(reader))));
            assertFalse(security.hasPermission(SubjectId.of(users.get("reader")), manageRight, client(1)));
            return null;
        });
        admin(() -> {
            assertTrue(security.getUser(users.get("ordinary")).isPresent());
            assertTrue(security.getUser(users.get("manager_b")).isPresent());
            assertFalse(permissionExists(users.get("ordinary"), reader, root));
            assertFalse(permissionExists(users.get("ordinary"), inspector, client(1)));
            assertTrue(permissionExists(users.get("manager_a"), reader, root));
        });
    }

    @Test
    void managerCannotGrantOrRevokeReaderAndReaderDoesNotChangeTheCeiling() {
        admin(() -> grant("manager_a", reader, root));
        var target = users.get("target");
        assertThrows(AccessDeniedException.class,
                () -> as("manager_a", () -> { security.grantPermission(new GrantPermissionCommand(
                        SubjectId.of(target), reader, root)); return null; }));
        assertThrows(AccessDeniedException.class,
                () -> as("manager_a", () -> { security.grantPermission(new GrantPermissionCommand(
                        SubjectId.of(users.get("manager_a")), reader, root)); return null; }));
        PermissionView ownReaderPermission = adminGet(() -> permission(users.get("manager_a"), reader, root));
        assertThrows(AccessDeniedException.class, () -> as("manager_a", () -> {
            security.revokePermission(ownReaderPermission.id()); return null;
        }));
        PermissionView otherReaderPermission = adminGet(() -> permission(users.get("reader"), reader, root));
        assertThrows(AccessDeniedException.class, () -> as("manager_a", () -> {
            security.revokePermission(otherReaderPermission.id()); return null;
        }));
        admin(() -> assertTrue(permissionExists(users.get("reader"), reader, root)));

        assertThrows(PrivilegeEscalationException.class,
                () -> as("manager_a", () -> { security.grantPermission(new GrantPermissionCommand(
                        SubjectId.of(target), manager, client(1))); return null; }));
        admin(() -> {
            assertFalse(permissionExists(target, reader, root));
            assertFalse(permissionExists(target, manager, client(1)));
            assertEquals(Set.of(inspector), security.getGrantableAuthorities(CLIENT_TYPE).stream()
                    .filter(view -> view.holderRoleName().equals(MANAGER_ROLE)).findFirst().orElseThrow()
                    .authorities().stream().map(view -> view.authorityId()).collect(java.util.stream.Collectors.toSet()));
        });
    }

    @Test
    void repeatedRunChangesNothing() {
        admin(() -> {
            int userCount = security.getUsers().size();
            int roleCount = security.getRoles().size();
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
            assertEquals(roleCount + 1, security.getRoles().size());
            assertEquals(rightCount + 2, security.getRights().size());
            assertTrue(role(MANAGER_ROLE).containedRights().contains(extraRight), "Rolleninhalt wird ergaenzt statt ersetzt");
            assertEquals(Set.of(viewRight), role(ASSOCIATE_ROLE).containedRights(),
                    "Associate role is repaired to its one-right contract");
            assertTrue(authorityIds(CLIENT_TYPE).containsAll(Set.of(extraAllowedRole, manager, inspector, associate)),
                    "bestehende Allowlist wird ergaenzt statt ersetzt");
            assertEquals(beforeCeiling, security.getGrantableAuthorities(CLIENT_TYPE).stream()
                    .filter(view -> view.holderRoleName().equals(MANAGER_ROLE)).findFirst().orElseThrow()
                    .authorities().stream().map(view -> view.authorityId()).collect(java.util.stream.Collectors.toSet()));
            assertEquals(8, storedAuthorityReferences().size());
        });
    }

    @Test
    void abortAtEachBootstrapCheckpointFailsClosedAndRetryCompletes() {
        List<String> checkpoints = List.of("rights", "roles", "manager_ceiling_ready", "role_contents",
                "client_allowance", "before_references");
        for (String checkpoint : checkpoints) {
            clearAuthorityReferencesForTest();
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
            assertTrue(storedAuthorityReferences().isEmpty(), "keine Fertigmeldung: " + checkpoint);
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
            assertEquals(8, storedAuthorityReferences().size(), "Wiederanlauf: " + checkpoint);
            admin(this::readAuthorityReferences);
            as("manager_a", () -> {
                assertTrue(service.canManage(1));
                assertTrue(service.canInspect(1));
                 assertEquals(Map.of(1L, de.oopexpert.checkit.domain.client.ClientRole.MANAGER), service.myClientRoles());
                return null;
            });
        }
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
        assertTrue(authorityIds(SecuritySystem.class.getName()).contains(reader));
        assertEquals(Set.of(inspector), security.getGrantableAuthorities(CLIENT_TYPE).stream()
                .filter(view -> view.holderRoleName().equals(MANAGER_ROLE)).findFirst().orElseThrow()
                .authorities().stream().map(view -> view.authorityId()).collect(java.util.stream.Collectors.toSet()));
        clearAuthorityReferences();
        assertTrue(storedAuthorityReferences().isEmpty());
        clientAccess.ensureAuthorities();
        readAuthorityReferences();
        assertEquals(8, storedAuthorityReferences().size());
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
        reader = authority(refs, READER_REFERENCE);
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
            clientAccess.ensureUnregistered(1);
            clientAccess.ensureUnregistered(1);
            assertTrue(assignments.managers(1).isEmpty());
            clientAccess.ensureRegistered(1);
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
            assertEquals(Map.of(1L, de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR), clientAccess.myClientRoles());
            return null;
        });
        admin(() -> grant("target", associate, client(1)));
        as("target", () -> {
            assertEquals(Map.of(1L, de.oopexpert.checkit.domain.client.ClientRole.ASSOCIATE), clientAccess.myClientRoles());
            return null;
        });
        admin(() -> grant("inspector", associate, client(1)));
        as("inspector", () -> {
            assertEquals(Map.of(1L, de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR),
                    clientAccess.myClientRoles(), "INSPECT hat Vorrang vor VIEW/ASSOCIATE");
            return null;
        });
        admin(() -> grant("inspector", manager, client(1)));
        as("inspector", () -> {
            assertEquals(Map.of(1L, de.oopexpert.checkit.domain.client.ClientRole.MANAGER), clientAccess.myClientRoles());
            return null;
        });
        Map<String, AuthorityReference> current = storedAuthorityReferences();
        Map<String, AuthorityReference> legacy = new LinkedHashMap<>(current);
        legacy.remove("RIGHT_VIEW");
        legacy.remove("ROLE_ASSOCIATE");
        replaceAuthorityReferencesForTest(legacy);
        as("manager_a", () -> {
            assertTrue(clientAccess.myClientRoles().isEmpty(), "alter Sechs-Referenz-Zustand bleibt fail-closed");
            return null;
        });
        replaceAuthorityReferencesForTest(Map.of("RIGHT_VIEW", current.get("RIGHT_VIEW")));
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

    protected void replaceAuthorityReferencesForTest(Map<String, AuthorityReference> values) {
        authorityRefPort.complete(values);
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
