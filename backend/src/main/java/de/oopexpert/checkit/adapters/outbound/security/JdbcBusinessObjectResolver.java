package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.ClientExistencePort;
import de.oopexpert.security.domain.model.SecuredObject;
import de.oopexpert.security.domain.model.ids.SecuredObjectId;
import de.oopexpert.security.ports.outbound.BusinessObjectResolverPort;
import java.util.Optional;

/** Resolves live tenant objects without borrowing a connection from the library's pool. */
public class JdbcBusinessObjectResolver implements BusinessObjectResolverPort {
    private final ClientExistencePort clients;

    public JdbcBusinessObjectResolver(ClientExistencePort clients) { this.clients = clients; }

    @Override
    public Optional<SecuredObject> resolve(SecuredObjectId id) {
        if (!ClientSecuredObject.class.getName().equals(id.typeId()) || !clients.exists(id.id())) return Optional.empty();
        return Optional.of(new ClientSecuredObject(id.id()));
    }
}
