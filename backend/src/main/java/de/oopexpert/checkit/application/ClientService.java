package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.domain.client.Client;
import de.oopexpert.checkit.domain.client.ClientAlreadyExistsException;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class ClientService {
    private static final Logger LOG = LoggerFactory.getLogger(ClientService.class);

    private final AuthenticationPort authentication;
    private final ClientAccessPort access;
    private final ClientRepositoryPort clients;
    private final ClientContextResolver contextResolver;

    public ClientService(AuthenticationPort authentication, ClientAccessPort access, ClientRepositoryPort clients,
            ClientContextResolver contextResolver) {
        this.authentication = authentication;
        this.access = access;
        this.clients = clients;
        this.contextResolver = contextResolver;
    }

    public List<ClientView> list() {
        requireAdministrator();
        return clients.findAll().stream()
                .sorted(GermanOrder.comparator(client -> client.name().value()))
                .map(ClientService::view)
                .toList();
    }

    public ClientView create(String rawName) {
        requireAdministrator();
        ClientName name = ClientName.from(rawName);
        access.ensureAuthorities();
        if (clients.findByNameKey(name.key()).isPresent()) throw new ClientAlreadyExistsException();

        String username = authentication.currentUser().username();
        Client created = clients.create(name.value(), name.key(), username);
        try {
            access.registerClient(created.id());
        } catch (RuntimeException registrationFailure) {
            compensateFailedRegistration(created, registrationFailure);
            throw registrationFailure;
        }
        return view(created);
    }

    private void compensateFailedRegistration(Client created, RuntimeException registrationFailure) {
        RuntimeException unregisterFailure = null;
        try {
            access.unregisterClient(created.id());
        } catch (RuntimeException failure) {
            unregisterFailure = failure;
            registrationFailure.addSuppressed(failure);
        }

        RuntimeException deleteFailure = null;
        try {
            clients.delete(created.id());
        } catch (RuntimeException failure) {
            deleteFailure = failure;
            registrationFailure.addSuppressed(failure);
        }

        if (unregisterFailure != null || deleteFailure != null) {
            LOG.error("Mandantenanlage kompensiert nicht vollstaendig: unregister={} delete={}",
                    failureType(unregisterFailure), failureType(deleteFailure));
        }
    }

    private static String failureType(RuntimeException failure) {
        return failure == null ? "none" : failure.getClass().getName();
    }

    public void requireAdministrator() {
        contextResolver.requireAdministrator();
    }

    public ClientDetail findDetail(String pathName) {
        requireAdministrator();
        Client client = clients.findByNameKey(ClientName.lookupKey(pathName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CLIENT_NOT_FOUND));
        var counts = clients.countContent(client.id());
        return new ClientDetail(client.name().value(), client.version(),
                new ClientDetail.Counts(counts.profiles(), counts.releasedProfiles(), counts.categories(),
                        counts.checkElementTypes(), counts.unitsUnderTest(), counts.checks()));
    }

    public ClientView rename(String pathName, String rawName, long expectedVersion) {
        requireAdministrator();
        ClientName name = ClientName.from(rawName);
        Client current = clients.findByNameKey(ClientName.lookupKey(pathName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.CLIENT_NOT_FOUND));
        if (current.name().value().equals(name.value())) return view(current);
        if (current.version() != expectedVersion) throw new de.oopexpert.checkit.domain.shared.VersionConflictException();

        clients.findByNameKey(name.key()).filter(other -> other.id() != current.id())
                .ifPresent(other -> { throw new ClientAlreadyExistsException(); });
        String username = authentication.currentUser().username();
        return view(clients.rename(current.id(), name.value(), name.key(), username, expectedVersion));
    }

    private static ClientView view(Client client) { return new ClientView(client.name().value(), client.version()); }

    public record ClientView(String name, long version) { }
    public record ClientDetail(String name, long version, Counts counts) {
        public record Counts(int profiles, int releasedProfiles, int categories, int checkElementTypes, int unitsUnderTest,
                int checks) { }
    }
}
