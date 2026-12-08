package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.CategoryTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.CheckElementType;
import de.oopexpert.checkit.domain.Importance;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Injectable(profiles = "test")
public class FakeCategoryTypeRepository extends CategoryTypeRepositoryPort {
    private final Map<Long, Map<Long, List<CategoryTypeAssignment>>> assignments = new HashMap<>();
    private final List<String> calls = new ArrayList<>();
    private long nextId = 1;
    private RuntimeException nextFailure;
    private String actor;

    public void reset() {
        assignments.clear();
        calls.clear();
        nextId = 1;
        nextFailure = null;
        actor = null;
    }

    public void failNext(RuntimeException failure) { nextFailure = failure; }
    public String lastActor() { return actor; }
    public List<String> calls() { return List.copyOf(calls); }

    public void changeBetweenRequests(long clientId, long categoryId, String typeName) {
        List<CategoryTypeAssignment> scoped = assignments.getOrDefault(clientId, Map.of()).getOrDefault(categoryId, List.of());
        for (int index = 0; index < scoped.size(); index++) {
            CategoryTypeAssignment current = scoped.get(index);
            if (current.typeName().key().equals(de.oopexpert.checkit.domain.CheckElementTypeName.lookupKey(typeName))) {
                scoped.set(index, new CategoryTypeAssignment(current.id(), current.typeName(), current.unit(), current.importance(),
                        current.version() + 1));
                return;
            }
        }
    }

    @Override
    public List<CategoryTypeAssignment> findAllByCategory(long clientId, long categoryId) {
        calls.add("findAllByCategory");
        failIfRequested();
        return List.copyOf(assignments.getOrDefault(clientId, Map.of()).getOrDefault(categoryId, List.of()));
    }

    @Override
    public Optional<CategoryTypeAssignment> findByTypeNameKey(long clientId, long categoryId, String typeNameKey) {
        calls.add("findByTypeNameKey");
        failIfRequested();
        return findAllWithoutRecording(clientId, categoryId).stream()
                .filter(item -> item.typeName().key().equals(typeNameKey)).findFirst();
    }

    @Override
    public CategoryTypeAssignment create(long clientId, long categoryId, CheckElementType type, Importance importance, String actor) {
        calls.add("create");
        this.actor = actor;
        failIfRequested();
        List<CategoryTypeAssignment> scoped = scoped(clientId, categoryId);
        if (scoped.stream().anyMatch(item -> item.typeName().key().equals(type.name().key()))) {
            throw new CategoryTypeAlreadyExistsException();
        }
        CategoryTypeAssignment created = new CategoryTypeAssignment(nextId++, type.name(), type.unit(), importance, 0);
        scoped.add(created);
        return created;
    }

    @Override
    public CategoryTypeAssignment changeImportance(long clientId, CategoryTypeAssignment current, Importance importance,
            String actor, long expectedVersion) {
        calls.add("changeImportance");
        this.actor = actor;
        failIfRequested();
        List<CategoryTypeAssignment> scoped = findById(clientId, current.id());
        if (scoped == null) throw new NotFoundException("CATEGORY_TYPE_NOT_FOUND");
        int index = indexOf(scoped, current.id());
        CategoryTypeAssignment existing = scoped.get(index);
        if (existing.version() != expectedVersion) throw new VersionConflictException();
        CategoryTypeAssignment updated = new CategoryTypeAssignment(existing.id(), existing.typeName(), existing.unit(), importance,
                existing.version() + 1);
        scoped.set(index, updated);
        return updated;
    }

    private List<CategoryTypeAssignment> findAllWithoutRecording(long clientId, long categoryId) {
        return assignments.getOrDefault(clientId, Map.of()).getOrDefault(categoryId, List.of());
    }

    private List<CategoryTypeAssignment> scoped(long clientId, long categoryId) {
        return assignments.computeIfAbsent(clientId, ignored -> new HashMap<>())
                .computeIfAbsent(categoryId, ignored -> new ArrayList<>());
    }

    private List<CategoryTypeAssignment> findById(long clientId, long id) {
        return assignments.getOrDefault(clientId, Map.of()).values().stream()
                .filter(items -> indexOf(items, id) >= 0).findFirst().orElse(null);
    }

    private static int indexOf(List<CategoryTypeAssignment> items, long id) {
        for (int index = 0; index < items.size(); index++) if (items.get(index).id() == id) return index;
        return -1;
    }

    private void failIfRequested() {
        if (nextFailure == null) return;
        RuntimeException failure = nextFailure;
        nextFailure = null;
        throw failure;
    }
}
