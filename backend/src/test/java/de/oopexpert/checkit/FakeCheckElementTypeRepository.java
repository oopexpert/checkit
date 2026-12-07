package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.CheckElementType;
import de.oopexpert.checkit.domain.CheckElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.CheckElementTypeName;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Injectable(profiles = "test")
public class FakeCheckElementTypeRepository extends CheckElementTypeRepositoryPort {
    private final Map<Long, List<CheckElementType>> values = new HashMap<>();
    private long nextId = 1;
    private RuntimeException nextFailure;
    private String lastActor;
    public void reset() { values.clear(); nextId = 1; nextFailure = null; lastActor = null; }
    public void failNextCreate() { nextFailure = new IllegalStateException("fake persistence failure"); }
    public void failNextCreate(RuntimeException failure) { nextFailure = failure; }
    public String lastActor() { return lastActor; }
    @Override public CheckElementType create(long clientId, CheckElementTypeName name, String unit, String actor) {
        lastActor = actor;
        if (nextFailure != null) { RuntimeException failure = nextFailure; nextFailure = null; throw failure; }
        if (findByNameKey(clientId, name.key()).isPresent()) throw new CheckElementTypeAlreadyExistsException();
        var created = new CheckElementType(nextId++, name, unit, 0);
        values.computeIfAbsent(clientId, ignored -> new ArrayList<>()).add(created); return created;
    }
    @Override public List<CheckElementType> findAllByClient(long clientId) { return List.copyOf(values.getOrDefault(clientId, List.of())); }
    @Override public Optional<CheckElementType> findByNameKey(long clientId, String nameKey) {
        return findAllByClient(clientId).stream().filter(value -> value.name().key().equals(nameKey)).findFirst();
    }
}
