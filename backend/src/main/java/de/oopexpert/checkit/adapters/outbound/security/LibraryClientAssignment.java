package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.AuthorityRefPort;
import de.oopexpert.checkit.ClientAssignmentPort;
import de.oopexpert.checkit.domain.client.AuthorityReference;
import de.oopexpert.checkit.domain.assignment.AssignmentChange;
import de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException;
import de.oopexpert.checkit.domain.assignment.UserSelectionUnavailableException;
import de.oopexpert.checkit.domain.identity.Username;
import de.oopexpert.oopdi.annotation.Injectable;
import de.oopexpert.security.domain.model.SecurityAction;
import de.oopexpert.security.domain.model.ids.AuthorityId;
import de.oopexpert.security.domain.model.ids.AuthorityType;
import de.oopexpert.security.domain.model.ids.SecuredObjectId;
import de.oopexpert.security.ports.inbound.command.GrantPermissionCommand;
import de.oopexpert.security.ports.inbound.view.UserView;
import de.oopexpert.security.ports.inbound.view.PermissionView;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.function.Supplier;

@Injectable(profiles = "prod")
public class LibraryClientAssignment extends ClientAssignmentPort {
    private static final String ADMIN_USERNAME = "security_admin";
    private static final String MANAGE_REFERENCE = "RIGHT_MANAGE";
    private static final String INSPECT_REFERENCE = "RIGHT_INSPECT";
    private static final String MANAGER_REFERENCE = "ROLE_MANAGER";
    private static final String ASSOCIATE_REFERENCE = "ROLE_ASSOCIATE";
    private static final String READER_REFERENCE = "ROLE_USER_DIRECTORY_READER";
    private static final String MANAGE_RIGHT_REFERENCE = "RIGHT_MANAGE";
    private static final String CLIENT_TYPE = ClientSecuredObject.class.getName();
    private static final Object ASSIGNMENT_LOCK = new Object();

    private final LibrarySecurity security;
    private final AuthorityRefPort references;
    private final SecurityExceptionTranslator translator;

    public LibraryClientAssignment(LibrarySecurity security, AuthorityRefPort references,
            SecurityExceptionTranslator translator) {
        this.security = security;
        this.references = references;
        this.translator = translator;
    }

    @Override
    public List<String> listUsernames() {
        return withTranslation(() -> {
            requireAdministratorUserContext();
            List<String> visibleNames = listVisibleUsers().stream().map(UserView::name)
                    .map(LibraryClientAssignment::normalize).distinct().toList();
            return visibleNames;
        });
    }

    @Override
    public boolean userExists(String username) {
        String normalized = normalize(username);
        return withTranslation(() -> {
            requireAdministratorUserContext();
            return security.useCase().getUsers().stream()
                    .map(UserView::name).map(LibraryClientAssignment::normalize)
                    .anyMatch(normalized::equals);
        });
    }

    @Override
    public Set<String> administrators() {
        return withTranslation(() -> Set.copyOf(security.useCase().getUsersWithAuthority(
                right(SecurityAction.PERMISSION_GRANT.rightName()), security.rootTarget()).stream()
                .map(UserView::name).map(LibraryClientAssignment::normalize).toList()));
    }

    @Override
    public List<String> managers(long clientId) {
        return usersWithRight(clientId, MANAGE_REFERENCE);
    }

    @Override
    public List<String> viewRightHolders(long clientId) {
        if (!hasViewReference()) return List.of();
        return usersWithRight(clientId, "RIGHT_VIEW");
    }

    @Override
    public List<String> associates(long clientId) {
        if (!hasViewReference()) return List.of();
        List<String> managerNames = managers(clientId);
        return viewRightHolders(clientId).stream()
                .filter(username -> !managerNames.contains(username))
                .filter(username -> !username.equals(ADMIN_USERNAME))
                .distinct().toList();
    }

    @Override
    public List<String> inspectRightHolders(long clientId) {
        List<String> holders = usersWithRight(clientId, INSPECT_REFERENCE);
        if (!hasViewReference()) return holders;
        Set<String> viewers = Set.copyOf(viewRightHolders(clientId));
        return holders.stream().filter(viewers::contains).toList();
    }

    @Override
    public List<String> inspectors(long clientId) {
        return withTranslation(() -> {
            SecuredObjectId target = new SecuredObjectId(clientId, CLIENT_TYPE);
            AuthorityId inspector = referenceAuthority("ROLE_INSPECTOR");
            Set<String> viewHolders = hasViewReference() ? Set.copyOf(viewRightHolders(clientId)) : Set.of();
            return security.useCase().getUsersWithAuthority(referenceRight(INSPECT_REFERENCE), target).stream()
                    .filter(user -> !hasViewReference() || viewHolders.contains(normalize(user.name())))
                    .filter(user -> security.useCase().getPermission(user.subjectId(), inspector, target).isPresent())
                    .map(UserView::name).map(LibraryClientAssignment::normalize).distinct().toList();
        }, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
    }

    @Override
    public AssignmentChange assignManager(long clientId, String username) {
        synchronized (ASSIGNMENT_LOCK) {
            var user = resolveUser(username).orElseThrow(
                    () -> new de.oopexpert.security.domain.model.exception.NotFoundException("User", username));
            SecuredObjectId target = new SecuredObjectId(clientId, CLIENT_TYPE);
            AuthorityId manager = referenceAuthority(MANAGER_REFERENCE);
            boolean created;
            try {
                Optional<PermissionView> existing = security.useCase().getPermission(user.subjectId(), manager, target);
                created = existing.isEmpty();
                if (created) {
                    security.useCase().grantPermission(new GrantPermissionCommand(user.subjectId(), manager, target));
                }
            } catch (RuntimeException failure) {
                throw translator.translate(failure, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
            }
            boolean repaired = reconcileAfterMainStep(user, "assign_reader");
            return created || repaired ? AssignmentChange.CHANGED : AssignmentChange.UNCHANGED;
        }
    }

    @Override
    public AssignmentChange assignAssociate(long clientId, String username) {
        synchronized (ASSIGNMENT_LOCK) {
            String normalizedUsername = normalize(username);
            UserView user = listVisibleUsers().stream()
                    .filter(candidate -> normalize(candidate.name()).equals(normalizedUsername))
                    .findFirst()
                    .orElseThrow(() -> new de.oopexpert.checkit.domain.shared.NotFoundException("USER_NOT_FOUND"));
            try {
                if (managers(clientId).contains(normalizedUsername)) {
                    throw new de.oopexpert.checkit.domain.shared.FieldConflictException("ASSOCIATE_VIA_MANAGER",
                            List.of(new de.oopexpert.checkit.domain.shared.FieldError("username", "ASSOCIATE_VIA_MANAGER")));
                }
                SecuredObjectId target = new SecuredObjectId(clientId, CLIENT_TYPE);
                AuthorityId associate = referenceAuthority(ASSOCIATE_REFERENCE);
                Optional<PermissionView> existing = security.useCase().getPermission(user.subjectId(), associate, target);
                if (existing.isPresent()) return AssignmentChange.UNCHANGED;
                security.useCase().grantPermission(new GrantPermissionCommand(user.subjectId(), associate, target));
                return AssignmentChange.CHANGED;
            } catch (de.oopexpert.checkit.domain.shared.FieldConflictException conflict) {
                throw conflict;
            } catch (UserSelectionUnavailableException unavailable) {
                throw unavailable;
            } catch (RuntimeException failure) {
                throw translator.translate(failure, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
            }
        }
    }

    @Override
    public AssignmentChange assignInspector(long clientId, String username) {
        synchronized (ASSIGNMENT_LOCK) {
            return withTranslation(() -> {
                String normalizedUsername = normalize(username);
                SecuredObjectId target = new SecuredObjectId(clientId, CLIENT_TYPE);
                if (!hasViewReference()) throw associateRequiredConflict();
                List<String> managerNames = managers(clientId);
                if (managerNames.contains(normalizedUsername)) {
                    throw inspectorViaManagerConflict();
                }

                List<UserView> viewedUsers = security.useCase().getUsersWithAuthority(referenceRight("RIGHT_VIEW"), target);
                UserView associate = viewedUsers.stream()
                        .filter(candidate -> !normalize(candidate.name()).equals(ADMIN_USERNAME))
                        .filter(candidate -> normalize(candidate.name()).equals(normalizedUsername))
                        .findFirst().orElseThrow(LibraryClientAssignment::associateRequiredConflict);
                AuthorityId inspector = referenceAuthority("ROLE_INSPECTOR");
                Optional<PermissionView> existing = security.useCase()
                        .getPermission(associate.subjectId(), inspector, target);
                if (existing.isPresent()) return AssignmentChange.UNCHANGED;
                assignmentStepCompleted("assign_inspector_after_associate_check");
                security.useCase().grantPermission(new GrantPermissionCommand(associate.subjectId(), inspector, target));
                return AssignmentChange.CHANGED;
            }, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
        }
    }

    @Override
    public AssignmentChange revokeInspector(long clientId, String username) {
        return withTranslation(() -> {
            String normalized = normalize(username);
            SecuredObjectId target = new SecuredObjectId(clientId, CLIENT_TYPE);
            UserView user = security.useCase().getUsersWithAuthority(referenceRight(INSPECT_REFERENCE), target).stream()
                    .filter(candidate -> normalize(candidate.name()).equals(normalized))
                    .findFirst().orElse(null);
            if (user == null) return AssignmentChange.UNCHANGED;
            Optional<PermissionView> permission = security.useCase().getPermission(user.subjectId(),
                    referenceAuthority("ROLE_INSPECTOR"), target);
            if (permission.isEmpty()) throw new de.oopexpert.checkit.domain.shared.FieldConflictException(
                    "INSPECTOR_VIA_MANAGER", List.of());
            security.useCase().revokePermission(permission.orElseThrow().id());
            return AssignmentChange.CHANGED;
        }, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
    }

    @Override
    public de.oopexpert.checkit.domain.assignment.AssociateRevocation revokeAssociate(long clientId, String username) {
        synchronized (ASSIGNMENT_LOCK) {
            try {
                String normalizedUsername = normalize(username);
                SecuredObjectId target = new SecuredObjectId(clientId, CLIENT_TYPE);
                UserView user = security.useCase().getUsersWithAuthority(referenceRight("RIGHT_VIEW"), target).stream()
                        .filter(candidate -> normalize(candidate.name()).equals(normalizedUsername))
                        .findFirst().orElse(null);
                if (user == null) return new de.oopexpert.checkit.domain.assignment.AssociateRevocation(false, false);
                if (managers(clientId).contains(normalizedUsername)) {
                    throw associateViaManagerConflict();
                }

                var inspector = referenceAuthority("ROLE_INSPECTOR");
                Optional<PermissionView> inspectorPermission = security.useCase()
                        .getPermission(user.subjectId(), inspector, target);
                boolean inspectorRevoked = false;
                if (inspectorPermission.isPresent()) {
                    try {
                        assignmentStepCompleted("revoke_associate_before_inspector_revoke");
                        security.useCase().revokePermission(inspectorPermission.orElseThrow().id());
                    } catch (RuntimeException failure) {
                        throw translator.translate(failure, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
                    }
                    inspectorRevoked = true;
                }

                Optional<PermissionView> associatePermission;
                try {
                    associatePermission = security.useCase()
                            .getPermission(user.subjectId(), referenceAuthority(ASSOCIATE_REFERENCE), target);
                } catch (RuntimeException failure) {
                    if (inspectorRevoked) throw new AssignmentIncompleteException();
                    throw translator.translate(failure, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
                }
                boolean associateRevoked = false;
                if (associatePermission.isPresent()) {
                    try {
                        assignmentStepCompleted("revoke_associate_before_associate_revoke");
                        security.useCase().revokePermission(associatePermission.orElseThrow().id());
                    } catch (RuntimeException failure) {
                        if (inspectorRevoked) throw new AssignmentIncompleteException();
                        throw failure;
                    }
                    associateRevoked = true;
                }
                return new de.oopexpert.checkit.domain.assignment.AssociateRevocation(associateRevoked, inspectorRevoked);
            } catch (de.oopexpert.checkit.domain.shared.FieldConflictException conflict) {
                throw conflict;
            } catch (AssignmentIncompleteException incomplete) {
                throw incomplete;
            } catch (RuntimeException failure) {
                throw translator.translate(failure, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
            }
        }
    }

    private static de.oopexpert.checkit.domain.shared.FieldConflictException associateViaManagerConflict() {
        return new de.oopexpert.checkit.domain.shared.FieldConflictException("ASSOCIATE_VIA_MANAGER",
                List.of(new de.oopexpert.checkit.domain.shared.FieldError("username", "ASSOCIATE_VIA_MANAGER")));
    }

    private static de.oopexpert.checkit.domain.shared.FieldConflictException associateRequiredConflict() {
        return new de.oopexpert.checkit.domain.shared.FieldConflictException("ASSOCIATE_REQUIRED",
                List.of(new de.oopexpert.checkit.domain.shared.FieldError("username", "ASSOCIATE_REQUIRED")));
    }

    private static de.oopexpert.checkit.domain.shared.FieldConflictException inspectorViaManagerConflict() {
        return new de.oopexpert.checkit.domain.shared.FieldConflictException("INSPECTOR_VIA_MANAGER",
                List.of(new de.oopexpert.checkit.domain.shared.FieldError("username", "INSPECTOR_VIA_MANAGER")));
    }

    private boolean hasViewReference() {
        AuthorityReference view = references.findAll().get("RIGHT_VIEW");
        return view != null && "RIGHT".equals(view.type());
    }

    @Override
    public AssignmentChange revokeManager(long clientId, String username) {
        synchronized (ASSIGNMENT_LOCK) {
            Optional<UserView> user = resolveUser(username);
            if (user.isEmpty()) return AssignmentChange.UNCHANGED;
            Optional<PermissionView> permission;
            try {
                permission = security.useCase().getPermission(user.orElseThrow().subjectId(),
                        referenceAuthority(MANAGER_REFERENCE), new SecuredObjectId(clientId, CLIENT_TYPE));
            } catch (RuntimeException failure) {
                throw translator.translate(failure, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
            }
            if (permission.isEmpty()) {
                return reconcile(user.orElseThrow()) ? AssignmentChange.CHANGED : AssignmentChange.UNCHANGED;
            }
            try {
                security.useCase().revokePermission(permission.orElseThrow().id());
            } catch (RuntimeException failure) {
                throw translator.translate(failure, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
            }
            reconcileAfterMainStep(user.orElseThrow(), "revoke_reader");
            return AssignmentChange.CHANGED;
        }
    }

    @Override
    public void reconcileReaders(Collection<String> usernames) {
        synchronized (ASSIGNMENT_LOCK) {
            for (String username : usernames) {
                resolveUser(username).ifPresent(this::reconcile);
            }
        }
    }

    @Override
    public void releaseReaders(long clientId, Collection<String> usernames) {
        synchronized (ASSIGNMENT_LOCK) {
            withTranslation(() -> {
                for (String username : usernames) {
                    resolveUser(username).ifPresent(user -> reconcile(user, "release", clientId));
                }
                return null;
            }, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
        }
    }

    private boolean reconcileAfterMainStep(UserView user, String operation) {
        try {
            return reconcile(user, operation);
        } catch (RuntimeException failure) {
            if (failure instanceof AssignmentIncompleteException incomplete) throw incomplete;
            throw new AssignmentIncompleteException();
        }
    }

    private boolean reconcile(UserView user) {
        return reconcile(user, "reconcile");
    }

    private boolean reconcile(UserView user, String operation) {
        return reconcile(user, operation, null);
    }

    private boolean reconcile(UserView user, String operation, Long excludedClientId) {
        var useCase = security.useCase();
        int managerClientCount = (int) useCase.getPermittedSecuredObjects(user.subjectId(),
                referenceRight(MANAGE_RIGHT_REFERENCE), ClientSecuredObject.class).stream()
                .filter(client -> excludedClientId == null || client.id().id() != excludedClientId)
                .count();
        AuthorityId reader = referenceAuthority(READER_REFERENCE);
        SecuredObjectId root = security.rootTarget();
        Optional<PermissionView> existing = useCase.getPermission(user.subjectId(), reader, root);
        if (managerClientCount > 0 && existing.isEmpty()) {
            assignmentStepCompleted(operation + "_before_reader_grant");
            useCase.grantPermission(new GrantPermissionCommand(user.subjectId(), reader, root));
            return true;
        }
        if (managerClientCount == 0 && existing.isPresent()) {
            assignmentStepCompleted(operation + "_before_reader_revoke");
            useCase.revokePermission(existing.orElseThrow().id());
            return true;
        }
        return false;
    }

    protected void assignmentStepCompleted(String step) { }

    private Optional<UserView> resolveUser(String username) {
        String normalized = normalize(username);
        return security.useCase().getUsers().stream()
                .filter(user -> normalize(user.name()).equals(normalized)).findFirst();
    }

    private List<UserView> listVisibleUsers() {
        List<UserView> visibleUsers = security.useCase().getUsers();
        boolean plausible = visibleUsers.stream().map(UserView::name)
                .map(LibraryClientAssignment::normalize).anyMatch(ADMIN_USERNAME::equals);
        if (!plausible) throw new UserSelectionUnavailableException();
        return visibleUsers.stream()
                .filter(user -> !normalize(user.name()).equals(ADMIN_USERNAME))
                .toList();
    }

    private void requireAdministratorUserContext() {
        if (!isAdministratorContext()) throw new UserSelectionUnavailableException();
    }

    private boolean isAdministratorContext() {
        return security.useCase().currentLogin()
                .map(login -> normalize(login.username()).equals(ADMIN_USERNAME))
                .orElse(false);
    }

    private AuthorityId referenceAuthority(String symbolicName) {
        AuthorityReference reference = references.findAll().get(symbolicName);
        if (reference == null || !"ROLE".equals(reference.type())) {
            throw new IllegalStateException("Required security authority reference is missing");
        }
        return new AuthorityId(AuthorityType.ROLE, reference.id());
    }

    private List<String> usersWithRight(long clientId, String symbolicName) {
        return withTranslation(() -> security.useCase().getUsersWithAuthority(
                referenceRight(symbolicName), new SecuredObjectId(clientId, ClientSecuredObject.class.getName()))
                .stream().map(UserView::name).map(LibraryClientAssignment::normalize).distinct().toList(),
                SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
    }

    private AuthorityId referenceRight(String symbolicName) {
        AuthorityReference reference = references.findAll().get(symbolicName);
        if (reference == null || !"RIGHT".equals(reference.type())) {
            throw new IllegalStateException("Required security authority reference is missing");
        }
        return new AuthorityId(AuthorityType.RIGHT, reference.id());
    }

    private AuthorityId right(String name) {
        return security.useCase().getRights().stream().filter(right -> right.name().equals(name))
                .map(view -> view.authorityId()).findFirst()
                .orElseThrow(() -> new IllegalStateException("Required security right is missing"));
    }

    private <T> T withTranslation(Supplier<T> operation) {
        return withTranslation(operation, SecurityExceptionTranslator.Operation.NONE);
    }

    private <T> T withTranslation(Supplier<T> operation, SecurityExceptionTranslator.Operation context) {
        try {
            return operation.get();
        } catch (UserSelectionUnavailableException unavailable) {
            throw unavailable;
        } catch (de.oopexpert.checkit.domain.shared.FieldConflictException conflict) {
            throw conflict;
        } catch (de.oopexpert.checkit.domain.identity.AccessDeniedException denied) {
            throw denied;
        } catch (RuntimeException failure) {
            throw translator.translate(failure, context);
        }
    }

    private static String normalize(String username) {
        return Username.normalize(username);
    }
}
