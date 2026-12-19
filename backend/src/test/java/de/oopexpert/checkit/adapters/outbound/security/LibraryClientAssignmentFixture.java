package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.AuthorityRefPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.checkit.domain.client.AuthorityReference;
import de.oopexpert.checkit.support.TestPasswordHasher;
import de.oopexpert.security.bootstrap.SecurityConfig;
import de.oopexpert.security.domain.model.ids.AuthorityId;
import de.oopexpert.security.domain.model.ids.AuthorityType;
import de.oopexpert.security.domain.model.ids.SecuredObjectId;
import de.oopexpert.security.domain.model.ids.SubjectId;
import de.oopexpert.security.domain.model.ids.UserId;
import de.oopexpert.security.ports.inbound.SecurityUseCase;
import de.oopexpert.security.ports.inbound.command.ChangeOwnPasswordCommand;
import de.oopexpert.security.ports.inbound.command.CreateUserCommand;
import de.oopexpert.security.ports.inbound.command.GrantPermissionCommand;
import de.oopexpert.security.ports.inbound.command.LoginCommand;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;

/** Test fixture shared by assignment adapters; deliberately contains no contract test methods. */
abstract class LibraryClientAssignmentFixture {
    static final String ADMIN = "security_admin";
    static final String INITIAL_PASSWORD = "Initial-Admin-Password-1";
    static final String PASSWORD = "Changed-Admin-Password-2";
    static final String USER_PASSWORD = "User-Password-123";
    static final String CLIENT_TYPE = ClientSecuredObject.class.getName();
    static final String INSPECT_RIGHT = "CHECKIT_CLIENT_INSPECT";
    static final String MANAGE_RIGHT = "CHECKIT_CLIENT_MANAGE";
    static final String INSPECTOR_ROLE = "CheckIt Inspector";
    static final String MANAGER_ROLE = "CheckIt Manager";
    static final String READER_ROLE = "CheckIt User Directory Reader";
    static final String READER_REFERENCE = "ROLE_USER_DIRECTORY_READER";

    protected final Map<Long, ClientSecuredObject> clients = new LinkedHashMap<>();
    protected LibraryClientAssignment assignments;
    protected AuthorityRefPort assignmentReferences;
    private Map<String, AuthorityReference> references = Map.of();
    private final Map<String, UserId> users = new LinkedHashMap<>();
    private LibrarySecurity library;
    protected LibraryClientAccess clientAccess;
    private SecurityUseCase security;
    private AuthorityId manager;
    private AuthorityId inspector;
    private AuthorityId reader;
    private String failAssignmentStep;

    protected SecurityConfig securityConfig() {
        return defaultSecurityConfig();
    }

    protected SecurityConfig defaultSecurityConfig() {
        return SecurityConfig.defaults().withInitialAdminPassword(INITIAL_PASSWORD)
                .withPasswordHasher(new TestPasswordHasher())
                .withBusinessObjectResolver(id -> java.util.Optional.ofNullable(
                        id.typeId().equals(CLIENT_TYPE) ? clients.get(id.id()) : null));
    }

    protected void initializePersistence() { }
    protected void initializeFixturePersistence() { initializePersistence(); }
    protected Map<String, AuthorityReference> storedAuthorityReferences() { return references; }
    protected boolean supportsRestart() { return false; }

    @BeforeEach
    void initializeAssignmentFixture() {
        TestPasswordHasher.enabled(true);
        clients.put(1L, new ClientSecuredObject(1));
        clients.put(2L, new ClientSecuredObject(2));
        initializeFixturePersistence();
        library = new LibrarySecurity(new DataSourcePort() {
            @Override public javax.sql.DataSource dataSource() { return null; }
        }, new de.oopexpert.checkit.ClientExistencePort() {
            @Override public boolean exists(long clientId) { return clients.containsKey(clientId); }
            @Override public List<Long> allIds() { return List.copyOf(clients.keySet()); }
        }, new Settings());
        library.initialize(securityConfig());
        security = library.useCase();
        security.login(new LoginCommand(ADMIN, INITIAL_PASSWORD));
        security.changeOwnPassword(new ChangeOwnPasswordCommand(INITIAL_PASSWORD, PASSWORD));
        for (String username : List.of("manager_a", "manager_b", "inspector", "reader", "ordinary", "target")) {
            users.put(username, security.createUser(new CreateUserCommand(username, USER_PASSWORD)).id());
        }
        clients.values().forEach(client -> security.registerSecuredObject(
                new de.oopexpert.security.ports.inbound.command.RegisterSecuredObjectCommand(client)));
        assignmentReferences = createAuthorityRefPort();
        clientAccess = new LibraryClientAccess(library, new SecurityExceptionTranslator(), assignmentReferences,
                new de.oopexpert.checkit.ClientExistencePort() {
                    @Override public boolean exists(long clientId) { return clients.containsKey(clientId); }
                    @Override public List<Long> allIds() { return List.copyOf(clients.keySet()); }
                });
        clientAccess.ensureAuthorities();
        manager = authority("ROLE_MANAGER");
        inspector = authority("ROLE_INSPECTOR");
        reader = authority(READER_REFERENCE);
        assignments = createClientAssignment(library, assignmentReferences);
        grant("manager_a", manager, client(1));
        grant("manager_b", manager, client(2));
        grant("inspector", inspector, client(1));
        grant("inspector", authority("ROLE_ASSOCIATE"), client(1));
        grant("reader", reader, library.rootTarget());
        security.logout();
    }

    protected AuthorityRefPort createAuthorityRefPort() {
        return new AuthorityRefPort() {
            @Override public Map<String, AuthorityReference> findAll() { return storedAuthorityReferences(); }
            @Override public void complete(Map<String, AuthorityReference> values) { references = Map.copyOf(values); }
        };
    }

    protected final void replaceAssignmentReferences(Map<String, AuthorityReference> values) {
        assignmentReferences.complete(values);
    }

    protected LibraryClientAssignment createClientAssignment(LibrarySecurity library, AuthorityRefPort refs) {
        return new LibraryClientAssignment(library, refs, new SecurityExceptionTranslator()) {
            @Override protected void assignmentStepCompleted(String step) {
                LibraryClientAssignmentFixture.this.assignmentStepCompleted(step);
            }
        };
    }

    protected void assignmentStepCompleted(String step) {
        assignmentStepAction.accept(step);
        if (step.equals(failAssignmentStep)) {
            failAssignmentStep = null;
            throw new IllegalStateException("injected assignment checkpoint failure");
        }
    }

    protected void failNextAssignmentStep(String step) { failAssignmentStep = step; }

    @AfterEach
    void closeAssignmentFixture() {
        if (security != null) security.logout();
        TestPasswordHasher.enabled(false);
        afterAssignmentFixtureClosed();
    }

    protected void afterAssignmentFixtureClosed() { }
    protected void afterTestFixturesClosed() { afterAssignmentFixtureClosed(); }

    protected final void onAssignmentStep(java.util.function.Consumer<String> action) {
        assignmentStepAction = action;
    }

    private java.util.function.Consumer<String> assignmentStepAction = step -> { };

    protected final void createTestUser(String username) {
        users.put(username, security.createUser(new CreateUserCommand(username, USER_PASSWORD)).id());
    }

    protected final void grant(String username, AuthorityId authority, SecuredObjectId target) {
        security.grantPermission(new GrantPermissionCommand(SubjectId.of(users.get(username)), authority, target));
    }

    protected final AuthorityId roleAuthority(String key) { return authority(key); }
    protected final SecurityUseCase currentSecurity() { return security; }
    protected final SecurityUseCase currentAdminSecurity() { return security; }
    protected final LibrarySecurity currentLibrarySecurity() { return library; }
    protected final UserId userId(String username) { return users.get(username); }
    protected final void admin(Runnable action) { as(ADMIN, () -> { action.run(); return null; }); }

    protected final <T> T as(String username, Supplier<T> action) {
        security.login(new LoginCommand(username, username.equals(ADMIN) ? PASSWORD : USER_PASSWORD));
        try { return action.get(); } finally { security.logout(); }
    }

    protected final boolean readerPermissionExists(String username) {
        var target = security.getUsers().stream().filter(user -> user.name().equals(username)).findFirst().orElseThrow();
        return security.getPermission(target.subjectId(), reader, library.rootTarget()).isPresent();
    }

    protected final long readerPermissionCount(String username) {
        var target = security.getUsers().stream().filter(user -> user.name().equals(username)).findFirst().orElseThrow();
        return security.getPermissions(target.subjectId()).stream()
                .filter(permission -> permission.authorityId().equals(reader)
                        && permission.target().equals(library.rootTarget())).count();
    }

    private AuthorityId authority(String key) {
        AuthorityReference reference = storedAuthorityReferences().get(key);
        return new AuthorityId(AuthorityType.valueOf(reference.type()), reference.id());
    }

    private SecuredObjectId client(long id) { return SecuredObjectId.of(clients.get(id)); }
}
