package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.domain.AccessDeniedException;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.ClientRole;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.PasswordChangeRequiredException;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable
public class ClientContextResolver {
    private final AuthenticationPort authentication;
    private final ClientRepositoryPort clients;

    public ClientContextResolver(AuthenticationPort authentication, ClientRepositoryPort clients) {
        this.authentication = authentication;
        this.clients = clients;
    }

    public ClientRef forAdministrator(String rawName) {
        requireAdministrator();
        var client = clients.findByNameKey(ClientName.lookupKey(rawName))
                .orElseThrow(() -> new NotFoundException("CLIENT_NOT_FOUND"));
        return new ClientRef(client.id(), client.name().value(), ClientRole.MANAGER);
    }

    public void requireAdministrator() {
        var current = authentication.currentUser();
        if (current.passwordChangeRequired()) throw new PasswordChangeRequiredException();
        requireAdministratorRole(current);
    }

    private static void requireAdministratorRole(de.oopexpert.checkit.domain.AuthenticatedUser current) {
        if (!current.canManageClients()) throw new AccessDeniedException();
    }
}
