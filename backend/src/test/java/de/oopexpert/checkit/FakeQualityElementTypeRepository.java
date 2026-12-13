package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.profile.QualityElementType;
import de.oopexpert.checkit.domain.profile.QualityElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.profile.QualityElementTypeName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Injectable(profiles = "test")
public class FakeQualityElementTypeRepository extends QualityElementTypeRepositoryPort {
    private final Map<Long, Map<Long, List<QualityElementType>>> types = new HashMap<>();
    private final List<String> calls = new ArrayList<>();
    private long nextId = 1;
    private String actor;
    private final Map<Long, List<String>> references = new HashMap<>();

    public List<String> calls() { return List.copyOf(calls); }
    public String lastActor() { return actor; }
    public void resetCalls() { calls.clear(); }
    public void reset() { types.clear(); calls.clear(); references.clear(); nextId = 1; actor = null; }
    public void references(long typeId, List<String> names) { references.put(typeId, List.copyOf(names)); }
    public void deleteByProfile(long clientId, long profileId) {
        Map<Long, List<QualityElementType>> clientTypes = types.get(clientId);
        if (clientTypes != null) clientTypes.remove(profileId);
    }

    @Override
    public List<QualityElementType> findAllByProfile(long clientId, long profileId) {
        calls.add("findAllByProfile");
        return List.copyOf(types.getOrDefault(clientId, Map.of()).getOrDefault(profileId, List.of()));
    }

    @Override
    public Optional<QualityElementType> findByNameKey(long clientId, long profileId, String nameKey) {
        calls.add("findByNameKey");
        return lookup(clientId, profileId, nameKey);
    }

    @Override
    public QualityElementType create(long clientId, long profileId, QualityElementTypeName name, String actor) {
        calls.add("create");
        this.actor = actor;
        List<QualityElementType> scoped = scoped(clientId, profileId);
        if (lookup(clientId, profileId, name.key()).isPresent()) throw new QualityElementTypeAlreadyExistsException();
        QualityElementType created = new QualityElementType(nextId++, profileId, name, 0);
        scoped.add(created);
        return created;
    }

    @Override
    public QualityElementType rename(long clientId, long profileId, long typeId, QualityElementTypeName name,
            String actor, long expectedVersion) {
        calls.add("rename");
        this.actor = actor;
        List<QualityElementType> scoped = types.getOrDefault(clientId, Map.of()).getOrDefault(profileId, List.of());
        int index = -1;
        for (int candidate = 0; candidate < scoped.size(); candidate++) {
            if (scoped.get(candidate).id() == typeId) { index = candidate; break; }
        }
        if (index < 0) throw new NotFoundException("QUALITY_ELEMENT_TYPE_NOT_FOUND");
        QualityElementType current = scoped.get(index);
        if (current.version() != expectedVersion) throw new VersionConflictException();
        if (lookup(clientId, profileId, name.key()).filter(other -> other.id() != typeId).isPresent()) {
            throw new QualityElementTypeAlreadyExistsException();
        }
        QualityElementType updated = new QualityElementType(typeId, profileId, name, current.version() + 1);
        scoped.set(index, updated);
        return updated;
    }

    @Override public void delete(long clientId, long profileId, long typeId) {
        calls.add("delete");
        if (!references.getOrDefault(typeId, List.of()).isEmpty()) {
            throw new de.oopexpert.checkit.domain.reference.ReferenceRestrictedException();
        }
        List<QualityElementType> scoped = types.getOrDefault(clientId, Map.of()).getOrDefault(profileId, List.of());
        boolean removed = scoped.removeIf(type -> type.id() == typeId);
        if (!removed) throw new NotFoundException("QUALITY_ELEMENT_TYPE_NOT_FOUND");
    }

    @Override public List<String> findQualityElementLabelsUsing(long clientId, long profileId, long typeId) {
        calls.add("findQualityElementLabelsUsing");
        return references.getOrDefault(typeId, List.of());
    }

    public QualityElementType create(long clientId, long profileId, String rawName, String actor) {
        return create(clientId, profileId, QualityElementTypeName.from(rawName), actor);
    }

    private Optional<QualityElementType> lookup(long clientId, long profileId, String key) {
        return types.getOrDefault(clientId, Map.of()).getOrDefault(profileId, List.of()).stream()
                .filter(type -> type.name().key().equals(key)).findFirst();
    }

    private List<QualityElementType> scoped(long clientId, long profileId) {
        return types.computeIfAbsent(clientId, ignored -> new HashMap<>())
                .computeIfAbsent(profileId, ignored -> new ArrayList<>());
    }
}
