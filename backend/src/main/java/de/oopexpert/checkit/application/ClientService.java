package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.domain.AccessDeniedException;
import de.oopexpert.checkit.domain.Client;
import de.oopexpert.checkit.domain.ClientAlreadyExistsException;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.text.Collator;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Injectable
public class ClientService {
    private static final Logger LOG = LoggerFactory.getLogger(ClientService.class);

    private final AuthenticationPort authentication;
    private final ClientAccessPort access;
    private final ClientRepositoryPort clients;

    public ClientService(AuthenticationPort authentication, ClientAccessPort access, ClientRepositoryPort clients) {
        this.authentication = authentication;
        this.access = access;
        this.clients = clients;
    }

    public List<ClientView> list() {
        requireAdministrator();
        Collator german = Collator.getInstance(Locale.GERMAN);
        german.setStrength(Collator.SECONDARY);
        return clients.findAll().stream()
                .sorted(Comparator.comparing((Client client) -> client.name().value(), german)
                        .thenComparing(client -> client.name().value(), String.CASE_INSENSITIVE_ORDER))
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
        var current = authentication.currentUser();
        if (current.passwordChangeRequired()) throw new de.oopexpert.checkit.domain.PasswordChangeRequiredException();
        if (!current.canManageClients()) {
            throw new AccessDeniedException();
        }
    }

    public ClientView find(String pathName) {
        requireAdministrator();
        return clients.findByNameKey(ClientName.lookupKey(pathName)).map(ClientService::view)
                .orElseThrow(() -> new NotFoundException("CLIENT_NOT_FOUND"));
    }

    public ClientView rename(String pathName, String rawName, long expectedVersion) {
        requireAdministrator();
        ClientName name = ClientName.from(rawName);
        Client current = clients.findByNameKey(ClientName.lookupKey(pathName))
                .orElseThrow(() -> new NotFoundException("CLIENT_NOT_FOUND"));
        if (current.name().value().equals(name.value())) return view(current);
        if (current.version() != expectedVersion) throw new de.oopexpert.checkit.domain.VersionConflictException();

        clients.findByNameKey(name.key()).filter(other -> other.id() != current.id())
                .ifPresent(other -> { throw new ClientAlreadyExistsException(); });
        String username = authentication.currentUser().username();
        return view(clients.rename(current.id(), name.value(), name.key(), username, expectedVersion));
    }

    private static ClientView view(Client client) { return new ClientView(client.name().value(), client.version()); }

    public record ClientView(String name, long version) { }
}
