package de.oopexpert.checkit.application;

import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientAssignmentPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.ClientNotEmptyException;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Injectable
public class ClientDeletionService {
    private static final Logger LOG = LoggerFactory.getLogger(ClientDeletionService.class);

    private final ClientContextResolver contexts;
    private final ClientRepositoryPort clients;
    private final ClientAccessPort access;
    private final ClientAssignmentPort assignments;

    public ClientDeletionService(ClientContextResolver contexts, ClientRepositoryPort clients,
            ClientAccessPort access, ClientAssignmentPort assignments) {
        this.contexts = contexts;
        this.clients = clients;
        this.access = access;
        this.assignments = assignments;
    }

    public void delete(String pathName) {
        contexts.requireAdministrator();
        var client = clients.findByNameKey(ClientName.lookupKey(pathName))
                .orElseThrow(() -> new NotFoundException("CLIENT_NOT_FOUND"));
        var counts = clients.countContent(client.id());
        if (!counts.isEmpty()) throw new ClientNotEmptyException(counts);

        List<String> managers = List.of();
        try {
            access.ensureAuthorities();
            managers = List.copyOf(assignments.managers(client.id()));
            assignments.releaseReaders(client.id(), managers);
            access.ensureUnregistered(client.id());
        } catch (RuntimeException failure) {
            compensateReaders(managers, failure);
            throw failure;
        }

        clients.deleteWithSchema(client.id());
    }

    private void compensateReaders(List<String> managers, RuntimeException originalFailure) {
        try {
            assignments.reconcileReaders(managers);
        } catch (RuntimeException compensationFailure) {
            originalFailure.addSuppressed(compensationFailure);
            LOG.error("Leserollen-Kompensation fehlgeschlagen: typ={}", compensationFailure.getClass().getName());
        }
    }
}
