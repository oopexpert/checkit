package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.AuthorityRefPort;
import de.oopexpert.checkit.ClientExistencePort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.domain.client.AuthorityReference;
import de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.oopdi.annotation.Injectable;
import de.oopexpert.security.domain.model.SecurityAction;
import de.oopexpert.security.domain.model.SecuritySystem;
import de.oopexpert.security.domain.model.ids.AuthorityId;
import de.oopexpert.security.domain.model.ids.RoleId;
import de.oopexpert.security.domain.model.ids.SecuredObjectId;
import de.oopexpert.security.domain.model.ids.SubjectId;
import de.oopexpert.security.ports.inbound.command.AddRightToRoleCommand;
import de.oopexpert.security.ports.inbound.command.RemoveRightFromRoleCommand;
import de.oopexpert.security.ports.inbound.command.CreateRightCommand;
import de.oopexpert.security.ports.inbound.command.CreateRoleCommand;
import de.oopexpert.security.ports.inbound.command.DeleteRoleCommand;
import de.oopexpert.security.ports.inbound.command.SetAllowedAuthoritiesCommand;
import de.oopexpert.security.ports.inbound.command.SetGrantableAuthoritiesCommand;
import de.oopexpert.security.ports.inbound.command.RegisterSecuredObjectCommand;
import de.oopexpert.security.ports.inbound.command.UnregisterSecuredObjectCommand;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.List;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Injectable(profiles = "prod")
public class LibraryClientAccess extends ClientAccessPort {
    private static final Logger LOG = LoggerFactory.getLogger(LibraryClientAccess.class);
    private static final Object BOOTSTRAP_LOCK = new Object();
    private static final String CLIENT_TYPE = ClientSecuredObject.class.getName();
    private static final String INSPECT_RIGHT = "CHECKIT_CLIENT_INSPECT";
    private static final String MANAGE_RIGHT = "CHECKIT_CLIENT_MANAGE";
    private static final String VIEW_RIGHT = "CHECKIT_CLIENT_VIEW";
    private static final String INSPECTOR_ROLE = "CheckIt Inspector";
    private static final String MANAGER_ROLE = "CheckIt Manager";
    private static final String ASSOCIATE_ROLE = "CheckIt Client Associate";
    private static final String READER_ROLE = "CheckIt User Directory Reader";
    private static final Map<String, String> CURRENT_REFERENCES = Map.of(
            "RIGHT_INSPECT", "RIGHT", "RIGHT_MANAGE", "RIGHT", "RIGHT_VIEW", "RIGHT",
            "ROLE_INSPECTOR", "ROLE", "ROLE_MANAGER", "ROLE", "ROLE_ASSOCIATE", "ROLE",
            "RIGHT_USER_READ", "RIGHT");
    private static final Map<String, String> LEGACY_REFERENCES = Map.of(
            "RIGHT_INSPECT", "RIGHT", "RIGHT_MANAGE", "RIGHT", "ROLE_INSPECTOR", "ROLE",
            "ROLE_MANAGER", "ROLE", "ROLE_USER_DIRECTORY_READER", "ROLE", "RIGHT_USER_READ", "RIGHT");

    private final LibrarySecurity security;
    private final SecurityExceptionTranslator translator;
    private final AuthorityRefPort references;
    private final ClientExistencePort clients;
    private String currentStep = "authority_lookup";

    public LibraryClientAccess(LibrarySecurity security, SecurityExceptionTranslator translator, AuthorityRefPort references,
            ClientExistencePort clients) {
        this.security = security;
        this.translator = translator;
        this.references = references;
        this.clients = clients;
    }

    @Override
    public void ensureAuthorities() {
        synchronized (BOOTSTRAP_LOCK) {
            try {
                currentStep = "authority_lookup";
                Map<String, AuthorityReference> before = references.findAll();
                ensureAuthoritiesInLibrary(isComplete(before));
            } catch (RuntimeException failure) {
                LOG.error("Rechte-Bootstrap fehlgeschlagen: step={} cause={}", currentStep, failure.getClass().getName());
                throw new RightsSetupUnavailableException(failure);
            }
        }
    }

    @Override
    public void registerClient(long clientId) {
        try {
            security.useCase().registerSecuredObject(new RegisterSecuredObjectCommand(new ClientSecuredObject(clientId)));
        } catch (RuntimeException failure) {
            throw translator.translate(failure, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
        }
    }

    @Override
    public void ensureRegistered(long clientId) {
        try {
            security.useCase().registerSecuredObject(new RegisterSecuredObjectCommand(new ClientSecuredObject(clientId)));
        } catch (de.oopexpert.security.domain.model.exception.SecuredObjectAlreadyRegisteredException alreadyRegistered) {
            // Idempotent setup: an existing registration is already the desired state.
        } catch (RuntimeException failure) {
            throw translator.translate(failure, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
        }
    }

    @Override
    public void unregisterClient(long clientId) {
        try {
            security.useCase().unregisterSecuredObject(new UnregisterSecuredObjectCommand(
                    new SecuredObjectId(clientId, CLIENT_TYPE)));
        } catch (RuntimeException failure) {
            throw translator.translate(failure, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
        }
    }

    @Override
    public void ensureUnregistered(long clientId) {
        try {
            security.useCase().unregisterSecuredObject(new UnregisterSecuredObjectCommand(
                    new SecuredObjectId(clientId, CLIENT_TYPE)));
        } catch (de.oopexpert.security.domain.model.exception.NotFoundException alreadyUnregistered) {
            // Deletion retries are idempotent although the library operation itself is not.
        } catch (RuntimeException failure) {
            throw translator.translate(failure, SecurityExceptionTranslator.Operation.CLIENT_OBJECT);
        }
    }

    private void ensureAuthoritiesInLibrary(boolean alreadyComplete) {
        currentStep = "rights";
        var useCase = security.useCase();
        var inspect = ensureRight(INSPECT_RIGHT);
        var manage = ensureRight(MANAGE_RIGHT);
        var view = ensureRight(VIEW_RIGHT);
        var userRead = findRight(SecurityAction.USER_READ.rightName()).authorityId();
        bootstrapStepCompleted("rights");
        currentStep = "roles";
        var inspector = ensureRole(INSPECTOR_ROLE);
        var manager = ensureRole(MANAGER_ROLE);
        var associate = ensureRole(ASSOCIATE_ROLE);
        bootstrapStepCompleted("roles");
        currentStep = "manager_ceiling_ready";
        setGrantableAuthorities(manager, inspector.authorityId());
        bootstrapStepCompleted("manager_ceiling_ready");
        currentStep = "role_contents";
        ensureOnlyRight(associate, view.authorityId());
        addIfMissing(inspector, inspect.authorityId());
        removeIfPresent(inspector, view.authorityId());
        addIfMissing(manager, manage.authorityId());
        addIfMissing(manager, inspector.authorityId());
        addIfMissing(manager, associate.authorityId());
        var permissionGrant = findRight(SecurityAction.PERMISSION_GRANT.rightName()).authorityId();
        var permissionRevoke = findRight(SecurityAction.PERMISSION_REVOKE.rightName()).authorityId();
        var permissionRead = findRight(SecurityAction.PERMISSION_READ.rightName()).authorityId();
        addIfMissing(manager, permissionGrant);
        addIfMissing(manager, permissionRevoke);
        addIfMissing(manager, permissionRead);
        bootstrapStepCompleted("role_contents");

        currentStep = "client_allowance";
        Set<AuthorityId> clientAllowed = new java.util.LinkedHashSet<>(useCase.getAllowedAuthorities(CLIENT_TYPE)
                .stream().map(allowedAuthority -> allowedAuthority.authorityId()).toList());
        clientAllowed.add(manager.authorityId());
        clientAllowed.add(inspector.authorityId());
        clientAllowed.add(associate.authorityId());
        currentStep = "client_allowance_write";
        useCase.setAllowedAuthorities(new SetAllowedAuthoritiesCommand(CLIENT_TYPE, clientAllowed));
        bootstrapStepCompleted("client_allowance");
        Map<String, AuthorityReference> complete = new LinkedHashMap<>();
        complete.put("RIGHT_INSPECT", reference(inspect.authorityId()));
        complete.put("RIGHT_MANAGE", reference(manage.authorityId()));
        complete.put("RIGHT_VIEW", reference(view.authorityId()));
        complete.put("ROLE_INSPECTOR", reference(inspector.authorityId()));
        complete.put("ROLE_MANAGER", reference(manager.authorityId()));
        complete.put("ROLE_ASSOCIATE", reference(associate.authorityId()));
        complete.put("RIGHT_USER_READ", reference(userRead));
        if (!alreadyComplete) {
            currentStep = "associate_migration";
            migrateAssociates(inspect.authorityId(), view.authorityId(), associate.authorityId());
            bootstrapStepCompleted("associate_migration");
            retireReader();
        }
        currentStep = "before_references";
        bootstrapStepCompleted("before_references");
        currentStep = "references_complete";
        references.complete(complete);
    }

    private void retireReader() {
        var useCase = security.useCase();
        long started = System.nanoTime();
        currentStep = "reader_permissions_revoked";
        var readerRole = useCase.getRoles().stream().filter(role -> role.name().equals(READER_ROLE))
                .findFirst().orElse(null);
        if (readerRole != null) {
            AuthorityId readerAuthority = readerRole.authorityId();
            Set<RoleId> rolesContainingReader = useCase.getRoles().stream()
                    .filter(role -> role.containedRights().contains(readerAuthority))
                    .map(role -> role.id()).collect(java.util.stream.Collectors.toSet());
            for (RoleId role : rolesContainingReader) {
                useCase.removeRightFromRole(new RemoveRightFromRoleCommand(role, readerAuthority));
            }
            Set<String> administrators = useCase.getUsersWithAuthority(permissionRight(), security.rootTarget()).stream()
                    .map(de.oopexpert.security.ports.inbound.view.UserView::name)
                    .map(LibraryClientAccess::normalizeUsername).collect(java.util.stream.Collectors.toSet());
            int revoked = 0;
            int skippedAdministrators = 0;
            for (var user : useCase.getUsers()) {
                var permission = useCase.getPermission(user.subjectId(), readerAuthority, security.rootTarget());
                if (permission.isPresent()) {
                    if (administrators.contains(normalizeUsername(user.name()))) {
                        skippedAdministrators++;
                    } else {
                        useCase.revokePermission(permission.orElseThrow().id());
                        revoked++;
                    }
                }
            }
            LOG.info("Wurzel-Reader-Berechtigungen entfernt: Benutzer={}", revoked);
            if (skippedAdministrators > 0) {
                LOG.info("Wurzel-Reader-Pruefung: Administratoren uebersprungen={}", skippedAdministrators);
            }
        }
        bootstrapStepCompleted("reader_permissions_revoked");

        currentStep = "reader_allowance_removed";
        readerRole = useCase.getRoles().stream().filter(role -> role.name().equals(READER_ROLE))
                .findFirst().orElse(null);
        if (readerRole != null) {
            Set<AuthorityId> rootAllowed = new java.util.LinkedHashSet<>(useCase
                    .getAllowedAuthorities(SecuritySystem.class.getName()).stream()
                    .map(allowedAuthority -> allowedAuthority.authorityId()).toList());
            if (rootAllowed.remove(readerRole.authorityId())) {
                useCase.setAllowedAuthorities(new SetAllowedAuthoritiesCommand(SecuritySystem.class.getName(), rootAllowed));
            }
        }
        bootstrapStepCompleted("reader_allowance_removed");

        currentStep = "reader_role_deleted";
        if (readerRole != null) {
            useCase.deleteRole(new DeleteRoleCommand(readerRole.id()));
        }
        bootstrapStepCompleted("reader_role_deleted");
        LOG.info("Wurzel-Reader-Rueckbau abgeschlossen: Dauer={}ms",
                Duration.ofNanos(System.nanoTime() - started).toMillis());
    }

    protected void bootstrapStepCompleted(String step) { }
    private void setGrantableAuthorities(de.oopexpert.security.ports.inbound.view.RoleView manager,
            AuthorityId inspector) {
        security.useCase().setGrantableAuthorities(new SetGrantableAuthoritiesCommand(manager.id(), CLIENT_TYPE,
                Set.of(inspector)));
    }

    private de.oopexpert.security.ports.inbound.view.RightView ensureRight(String name) {
        var useCase = security.useCase();
        return useCase.getRights().stream().filter(right -> right.name().equals(name)).findFirst().orElseGet(() -> {
            try {
                return useCase.createRight(new CreateRightCommand(name));
            } catch (RuntimeException duplicateOrFailure) {
                return useCase.getRights().stream().filter(right -> right.name().equals(name)).findFirst()
                        .orElseThrow(() -> duplicateOrFailure);
            }
        });
    }

    private de.oopexpert.security.ports.inbound.view.RightView findRight(String name) {
        return security.useCase().getRights().stream().filter(right -> right.name().equals(name)).findFirst()
                .orElseThrow(() -> new IllegalStateException("Required security right is missing"));
    }

    private de.oopexpert.security.ports.inbound.view.RoleView ensureRole(String name) {
        var useCase = security.useCase();
        return useCase.getRoles().stream().filter(role -> role.name().equals(name)).findFirst().orElseGet(() -> {
            try {
                return useCase.createRole(new CreateRoleCommand(name));
            } catch (RuntimeException duplicateOrFailure) {
                return useCase.getRoles().stream().filter(role -> role.name().equals(name)).findFirst()
                        .orElseThrow(() -> duplicateOrFailure);
            }
        });
    }

    private void addIfMissing(de.oopexpert.security.ports.inbound.view.RoleView role, AuthorityId authority) {
        if (!role.containedRights().contains(authority)) {
            security.useCase().addRightToRole(new AddRightToRoleCommand(role.id(), authority));
        }
    }

    private void ensureOnlyRight(de.oopexpert.security.ports.inbound.view.RoleView role, AuthorityId authority) {
        var current = security.useCase().getRoles().stream().filter(item -> item.id().equals(role.id())).findFirst()
                .orElseThrow();
        current.containedRights().stream().filter(existing -> !existing.equals(authority))
                .forEach(existing -> security.useCase().removeRightFromRole(
                        new RemoveRightFromRoleCommand(role.id(), existing)));
        var updated = security.useCase().getRoles().stream().filter(item -> item.id().equals(role.id())).findFirst()
                .orElseThrow();
        addIfMissing(updated, authority);
    }

    private void removeIfPresent(de.oopexpert.security.ports.inbound.view.RoleView role, AuthorityId authority) {
        var current = security.useCase().getRoles().stream().filter(item -> item.id().equals(role.id())).findFirst()
                .orElseThrow();
        if (current.containedRights().contains(authority)) {
            security.useCase().removeRightFromRole(new RemoveRightFromRoleCommand(role.id(), authority));
        }
    }

    private boolean migrateAssociates(AuthorityId inspectRight, AuthorityId viewRight, AuthorityId associateRole) {
        long started = System.nanoTime();
        List<Long> clientIds = clients.allIds();
        Set<String> administrators = security.useCase().getUsersWithAuthority(
                permissionRight(), security.rootTarget()).stream()
                .map(de.oopexpert.security.ports.inbound.view.UserView::name)
                .map(LibraryClientAccess::normalizeUsername).collect(java.util.stream.Collectors.toSet());
        int migrated = 0;
        int skippedAdministrators = 0;
        for (long clientId : clientIds) {
            SecuredObjectId target = new SecuredObjectId(clientId, CLIENT_TYPE);
            Map<Long, de.oopexpert.security.ports.inbound.view.UserView> inspectorUsers = usersWith(inspectRight, target);
            Set<Long> viewUsers = usersWith(viewRight, target).keySet();
            for (var user : inspectorUsers.values()) {
                if (viewUsers.contains(user.subjectId().value())) continue;
                if (administrators.contains(normalizeUsername(user.name()))) {
                    skippedAdministrators++;
                    continue;
                }
                if (grantAssociateIfMissing(user.subjectId(), associateRole, target)) {
                    migrated++;
                    bootstrapStepCompleted("associate_migration_granted");
                }
            }
        }
        long elapsed = Duration.ofNanos(System.nanoTime() - started).toMillis();
        LOG.info("Zugehoerigkeit migriert: Mandanten={}, Pruefer={}, Dauer={}ms", clientIds.size(), migrated, elapsed);
        if (skippedAdministrators > 0) {
            LOG.info("Zugehoerigkeit uebersprungen: Administratoren={}", skippedAdministrators);
        }
        return migrated > 0;
    }

    private Map<Long, de.oopexpert.security.ports.inbound.view.UserView> usersWith(AuthorityId authority,
            SecuredObjectId target) {
        Map<Long, de.oopexpert.security.ports.inbound.view.UserView> result = new LinkedHashMap<>();
        security.useCase().getUsersWithAuthority(authority, target)
                .forEach(user -> result.put(user.subjectId().value(), user));
        return result;
    }

    private boolean grantAssociateIfMissing(SubjectId subject, AuthorityId associate, SecuredObjectId target) {
        var existing = security.useCase().getPermission(subject, associate, target);
        if (existing.isPresent()) return false;
        try {
            security.useCase().grantPermission(new de.oopexpert.security.ports.inbound.command.GrantPermissionCommand(
                    subject, associate, target));
            return true;
        } catch (RuntimeException possibleDuplicate) {
            if (security.useCase().getPermission(subject, associate, target).isPresent()) return false;
            throw possibleDuplicate;
        }
    }

    private AuthorityId permissionRight() {
        var right = findRight(SecurityAction.PERMISSION_GRANT.rightName());
        return right.authorityId();
    }

    private static String normalizeUsername(String username) {
        return username.toLowerCase(java.util.Locale.ROOT);
    }


    private boolean isComplete(Map<String, AuthorityReference> current) {
        return hasExactReferences(current, CURRENT_REFERENCES);
    }

    private boolean isLegacyComplete(Map<String, AuthorityReference> current) {
        return hasExactReferences(current, LEGACY_REFERENCES);
    }

    private boolean hasExactReferences(Map<String, AuthorityReference> current,
            Map<String, String> requiredReferences) {
        return requiredReferences.entrySet().stream().allMatch(entry -> {
            AuthorityReference reference = current.get(entry.getKey());
            return reference != null && entry.getValue().equals(reference.type());
        }) && current.size() == requiredReferences.size();
    }

    private boolean hasClientReference(Map<String, AuthorityReference> current, String key) {
        AuthorityReference reference = current.get(key);
        return reference != null && "RIGHT".equals(reference.type());
    }

    private AuthorityReference reference(AuthorityId id) { return new AuthorityReference(id.type().name(), id.value()); }

    @Override
    public boolean canManage(long clientId) { return hasClientRight(clientId, "RIGHT_MANAGE"); }

    @Override
    public boolean canInspect(long clientId) {
        try {
            if (!clients.exists(clientId)) return false;
            Map<String, AuthorityReference> stored = references.findAll();
            boolean current = isComplete(stored);
            if (!current && !isLegacyComplete(stored)) return false;
            if (!hasClientReference(stored, "RIGHT_INSPECT")) return false;
            var login = security.useCase().currentLogin();
            if (login.isEmpty()) return false;
            SubjectId subject = SubjectId.of(login.orElseThrow().userId());
            SecuredObjectId target = new SecuredObjectId(clientId, CLIENT_TYPE);
            if (!security.useCase().hasPermission(subject, rightAuthority(stored.get("RIGHT_INSPECT")), target)) {
                return false;
            }
            if (!current) return true;
            if (!hasClientReference(stored, "RIGHT_VIEW")) return false;
            return security.useCase().hasPermission(subject, rightAuthority(stored.get("RIGHT_VIEW")), target);
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    @Override
    public Map<Long, ClientRole> myClientRoles() {
        try {
            Map<String, AuthorityReference> stored = references.findAll();
            boolean current = isComplete(stored);
            if (!current && !isLegacyComplete(stored)) return Map.of();
            var login = security.useCase().currentLogin();
            if (login.isEmpty()) return Map.of();
            SubjectId subject = SubjectId.of(login.orElseThrow().userId());
            var permittedManagers = security.useCase().getPermittedSecuredObjects(subject,
                    new AuthorityId(de.oopexpert.security.domain.model.ids.AuthorityType.RIGHT,
                            stored.get("RIGHT_MANAGE").id()), ClientSecuredObject.class);
            var permittedInspectors = security.useCase().getPermittedSecuredObjects(subject,
                    new AuthorityId(de.oopexpert.security.domain.model.ids.AuthorityType.RIGHT,
                            stored.get("RIGHT_INSPECT").id()), ClientSecuredObject.class);
            Map<Long, ClientRole> roles = new LinkedHashMap<>();
            permittedManagers.forEach(view -> roles.put(view.id().id(), ClientRole.MANAGER));
            if (current) {
                var permittedAssociates = security.useCase().getPermittedSecuredObjects(subject,
                        new AuthorityId(de.oopexpert.security.domain.model.ids.AuthorityType.RIGHT,
                                stored.get("RIGHT_VIEW").id()), ClientSecuredObject.class);
                Set<Long> viewedClientIds = permittedAssociates.stream().map(view -> view.id().id())
                        .collect(java.util.stream.Collectors.toSet());
                Set<Long> inspectedClientIds = permittedInspectors.stream().map(view -> view.id().id())
                        .collect(java.util.stream.Collectors.toSet());
                permittedInspectors.stream().filter(view -> viewedClientIds.contains(view.id().id()))
                        .forEach(view -> roles.putIfAbsent(view.id().id(), ClientRole.INSPECTOR));
                permittedAssociates.stream().filter(view -> !inspectedClientIds.contains(view.id().id()))
                        .forEach(view -> roles.putIfAbsent(view.id().id(), ClientRole.ASSOCIATE));
            } else {
                permittedInspectors.forEach(view -> roles.putIfAbsent(view.id().id(), ClientRole.INSPECTOR));
            }
            return Map.copyOf(roles);
        } catch (RuntimeException ignored) {
            LOG.warn("Mandantenrollen konnten nicht geladen werden: {}", ignored.getClass().getName());
            return Map.of();
        }
    }

    private boolean hasClientRight(long clientId, String symbolicName) {
        try {
            if (!clients.exists(clientId)) return false;
            Map<String, AuthorityReference> stored = references.findAll();
            boolean current = isComplete(stored);
            if (!current && !isLegacyComplete(stored)) return false;
            if (!hasClientReference(stored, symbolicName)) return false;
            AuthorityReference reference = stored.get(symbolicName);
            var login = security.useCase().currentLogin();
            if (login.isEmpty()) return false;
            return security.useCase().hasPermission(SubjectId.of(login.orElseThrow().userId()), rightAuthority(reference),
                    new SecuredObjectId(clientId, CLIENT_TYPE));
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    private AuthorityId rightAuthority(AuthorityReference reference) {
        return new AuthorityId(de.oopexpert.security.domain.model.ids.AuthorityType.RIGHT, reference.id());
    }

}
