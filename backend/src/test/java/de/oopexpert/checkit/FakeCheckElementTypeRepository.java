package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.CheckElementType;
import de.oopexpert.checkit.domain.CheckElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.CheckElementTypeName;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.VersionConflictException;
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
    @Override public Optional<CheckElementType> findById(long clientId, long typeId) {
        return findAllByClient(clientId).stream().filter(value -> value.id() == typeId).findFirst();
    }
    @Override public CheckElementType update(long clientId, long typeId, CheckElementTypeName name, String unit, String actor, long version) {
        lastActor = actor;
        if (nextFailure != null) { RuntimeException failure = nextFailure; nextFailure = null; throw failure; }
        var current = findById(clientId, typeId).orElseThrow(() -> new NotFoundException("CHECK_ELEMENT_TYPE_NOT_FOUND"));
        if (current.version() != version) throw new VersionConflictException();
        if (findByNameKey(clientId, name.key()).filter(other -> other.id() != typeId).isPresent()) throw new CheckElementTypeAlreadyExistsException();
        var updated = new CheckElementType(typeId, name, unit, version + 1);
        values.get(clientId).replaceAll(value -> value.id() == typeId ? updated : value);
        return updated;
    }
}
