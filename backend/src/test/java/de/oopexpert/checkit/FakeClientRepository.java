package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.Client;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Collection;

@Injectable(profiles = "test")
public class FakeClientRepository extends ClientRepositoryPort {
    private final List<Client> clients = new ArrayList<>();
    private long nextId = 1;

    public void reset() {
        clients.clear();
        nextId = 1;
    }

    @Override public Optional<Client> findByNameKey(String key) {
        return clients.stream().filter(client -> client.name().key().equals(key)).findFirst();
    }
    @Override public Optional<Client> findById(long id) { return clients.stream().filter(client -> client.id() == id).findFirst(); }
    @Override public List<Client> findAll() { return List.copyOf(clients); }
    @Override public List<Client> findByIds(Collection<Long> ids) {
        return clients.stream().filter(client -> ids.contains(client.id())).toList();
    }
    @Override public Client create(String name, String key, String username) {
        Client client = new Client(nextId++, new ClientName(name, key));
        clients.add(client);
        return client;
    }
    @Override public void delete(long id) { clients.removeIf(client -> client.id() == id); }
    @Override public Client rename(long id, String name, String key, String username, long expectedVersion) {
        Client current = findById(id).orElseThrow();
        if (current.version() != expectedVersion) throw new de.oopexpert.checkit.domain.VersionConflictException();
        Client updated = new Client(id, new ClientName(name, key), current.version() + 1);
        clients.set(clients.indexOf(current), updated);
        return updated;
    }
}
