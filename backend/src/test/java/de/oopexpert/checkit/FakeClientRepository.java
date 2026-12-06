package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.Client;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "test")
public class FakeClientRepository extends ClientRepositoryPort {
    private final List<Client> clients = new ArrayList<>();
    private long nextId = 1;

    @Override public Optional<Client> findByNameKey(String key) {
        return clients.stream().filter(client -> client.name().key().equals(key)).findFirst();
    }
    @Override public List<Client> findAll() { return List.copyOf(clients); }
    @Override public Client create(String name, String key, String username) {
        Client client = new Client(nextId++, new ClientName(name, key));
        clients.add(client);
        return client;
    }
    @Override public void delete(long id) { clients.removeIf(client -> client.id() == id); }
}
