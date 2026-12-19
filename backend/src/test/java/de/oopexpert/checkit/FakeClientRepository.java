package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.client.Client;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Collection;
import java.util.Map;
import java.util.LinkedHashMap;

@Injectable(profiles = "test")
public class FakeClientRepository extends ClientRepositoryPort {
    private final List<Client> clients = new ArrayList<>();
    private long nextId = 1;
    private final Map<Long, de.oopexpert.checkit.domain.client.ClientContentCounts> content = new LinkedHashMap<>();
    private final List<String> calls = new ArrayList<>();
    private final Map<String, RuntimeException> failures = new LinkedHashMap<>();
    private boolean recordLookups;
    private final FakeProfileReleaseRepository releases;
    private java.util.function.ToIntFunction<Long> checkCounter;
    private java.util.function.LongConsumer checkDeleter;

    public FakeClientRepository(FakeProfileReleaseRepository releases) { this.releases = releases; }

    /** Registered once by the fake check store (survives {@code reset()}): counts and removes the checks of a client. */
    public void attachChecks(java.util.function.ToIntFunction<Long> counter, java.util.function.LongConsumer deleter) {
        this.checkCounter = counter;
        this.checkDeleter = deleter;
    }

    public void reset() {
        clients.clear();
        nextId = 1;
        content.clear();
        calls.clear();
        failures.clear();
        recordLookups = false;
    }

    public List<String> calls() { return List.copyOf(calls); }
    public void clearCalls() { calls.clear(); }
    public void startRecordingLookups() { calls.clear(); recordLookups = true; }
    public void stopRecordingLookups() { recordLookups = false; calls.clear(); }
    public void failNext(String call, RuntimeException failure) { failures.put(call, failure); }
    public void setContent(long clientId, de.oopexpert.checkit.domain.client.ClientContentCounts counts) {
        content.put(clientId, counts);
    }
    public void adjustProfileCount(long clientId, int difference) {
        var counts = content.getOrDefault(clientId, new de.oopexpert.checkit.domain.client.ClientContentCounts(0, 0, 0));
        int profiles = Math.max(0, counts.profiles() + difference);
        content.put(clientId, new de.oopexpert.checkit.domain.client.ClientContentCounts(
                counts.categories(), counts.checkElementTypes(), counts.unitsUnderTest(), profiles,
                counts.releasedProfiles(), counts.checks()));
    }
    private void called(String call) {
        calls.add(call);
        RuntimeException failure = failures.remove(call);
        if (failure != null) throw failure;
    }

    @Override public Optional<Client> findByNameKey(String key) {
        if (recordLookups) calls.add("findByNameKey:" + key);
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
    @Override public de.oopexpert.checkit.domain.client.ClientContentCounts countContent(long id) {
        called("countContent:" + id);
        var counts = content.getOrDefault(id, new de.oopexpert.checkit.domain.client.ClientContentCounts(0, 0, 0));
        if (checkCounter == null) return counts;
        return new de.oopexpert.checkit.domain.client.ClientContentCounts(counts.categories(), counts.checkElementTypes(),
                counts.unitsUnderTest(), counts.profiles(), counts.releasedProfiles(), checkCounter.applyAsInt(id));
    }
    @Override public void deleteWithSchema(long id) {
        called("deleteWithSchema:" + id);
        if (checkDeleter != null) checkDeleter.accept(id);
        clients.removeIf(client -> client.id() == id);
        releases.deleteClient(id);
    }
    @Override public Client rename(long id, String name, String key, String username, long expectedVersion) {
        Client current = findById(id).orElseThrow();
        if (current.version() != expectedVersion) throw new de.oopexpert.checkit.domain.shared.VersionConflictException();
        Client updated = new Client(id, new ClientName(name, key), current.version() + 1);
        clients.set(clients.indexOf(current), updated);
        return updated;
    }
}
