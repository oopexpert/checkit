package de.oopexpert.checkit.application;

import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.oopdi.annotation.Injectable;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class ClientDeletionService {
    private final ClientContextResolver contexts;
    private final ClientRepositoryPort clients;
    private final ClientAccessPort access;
    public ClientDeletionService(ClientContextResolver contexts, ClientRepositoryPort clients,
            ClientAccessPort access) {
        this.contexts = contexts;
        this.clients = clients;
        this.access = access;
    }

    public void delete(String pathName) {
        contexts.requireAdministrator();
        var client = clients.findByNameKey(ClientName.lookupKey(pathName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CLIENT_NOT_FOUND));
        access.ensureAuthorities();
        access.ensureUnregistered(client.id());
        clients.deleteWithSchema(client.id());
    }
}
