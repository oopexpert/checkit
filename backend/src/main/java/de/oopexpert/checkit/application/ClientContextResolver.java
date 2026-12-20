package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.identity.PasswordChangeRequiredException;
import java.util.Map;
import de.oopexpert.oopdi.annotation.Injectable;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class ClientContextResolver {
    private final AuthenticationPort authentication;
    private final ClientRepositoryPort clients;
    private final ClientAccessPort access;

    public ClientContextResolver(AuthenticationPort authentication, ClientRepositoryPort clients, ClientAccessPort access) {
        this.authentication = authentication;
        this.clients = clients;
        this.access = access;
    }

    public ClientRef forAdministrator(String rawName) {
        requireAdministrator();
        var client = clients.findByNameKey(ClientName.lookupKey(rawName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CLIENT_NOT_FOUND));
        return new ClientRef(client.id(), client.name().value(), ClientRole.MANAGER);
    }

    public void requireAdministrator() {
        var current = authentication.currentUser();
        if (current.passwordChangeRequired()) throw new PasswordChangeRequiredException();
        requireAdministratorRole(current);
    }

    public void requireNonAdministrator() {
        var current = authentication.currentUser();
        if (current.passwordChangeRequired()) throw new PasswordChangeRequiredException();
        if (current.canManageClients()) throw new AccessDeniedException();
    }

    public ClientRef forMember(String rawName) {
        var current = authentication.currentUser();
        if (current.passwordChangeRequired()) throw new PasswordChangeRequiredException();
        if (current.canManageClients()) throw new AccessDeniedException();
        var roles = access.myClientRoles();
        var client = clients.findByNameKey(ClientName.lookupKey(rawName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CLIENT_NOT_FOUND));
        var role = roles.get(client.id());
        if (role == null) throw new NotFoundException(ErrorCodes.CLIENT_NOT_FOUND);
        return new ClientRef(client.id(), client.name().value(), role);
    }

    public ClientRef forManager(String rawName) {
        var ref = forMember(rawName);
        if (ref.role() != ClientRole.MANAGER) throw new AccessDeniedException();
        return ref;
    }

    public ClientRef forInspector(String rawName) {
        var ref = forMember(rawName);
        if (ref.role() != ClientRole.MANAGER && ref.role() != ClientRole.INSPECTOR) {
            throw new AccessDeniedException();
        }
        return ref;
    }

    private static void requireAdministratorRole(de.oopexpert.checkit.domain.identity.AuthenticatedUser current) {
        if (!current.canManageClients()) throw new AccessDeniedException();
    }
}
