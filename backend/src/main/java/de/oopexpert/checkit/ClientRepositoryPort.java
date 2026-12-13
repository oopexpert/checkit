package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.client.Client;
import de.oopexpert.checkit.domain.client.ClientContentCounts;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Optional;
import java.util.Collection;

@Injectable(profiles = "port")
public class ClientRepositoryPort {
    public ClientRepositoryPort() { }

    public Optional<Client> findByNameKey(String nameKey) { throw new UnsupportedOperationException(); }
    public Optional<Client> findById(long clientId) { throw new UnsupportedOperationException(); }
    public List<Client> findByIds(Collection<Long> clientIds) { throw new UnsupportedOperationException(); }
    public List<Client> findAll() { throw new UnsupportedOperationException(); }
    public Client create(String name, String nameKey, String username) { throw new UnsupportedOperationException(); }
    public Client rename(long clientId, String name, String nameKey, String username, long expectedVersion) {
        throw new UnsupportedOperationException();
    }
    public void delete(long clientId) { throw new UnsupportedOperationException(); }
    /** New foreign keys referencing client or check_schema (also checks and their child tables) must be included in the {@code JdbcClientRepository} deletion cascade and these counts; the guard test in ClientRepositoryIT enforces the cascade. */
    public ClientContentCounts countContent(long clientId) { throw new UnsupportedOperationException(); }
    public void deleteWithSchema(long clientId) { throw new UnsupportedOperationException(); }
}
