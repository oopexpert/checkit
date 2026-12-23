package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.schema.CategoryTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.schema.CheckElementType;
import de.oopexpert.checkit.domain.schema.Importance;
import de.oopexpert.checkit.domain.schema.Level;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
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
    private final Map<String, List<String>> blockers = new HashMap<>();
    private final Map<String, List<String>> profileBlockers = new HashMap<>();
    private final Map<String, List<String>> profileNames = new HashMap<>();
    /** Units whose check element only exists through an inspector entry: they go with the assignment, never block it. */
    private final Map<String, List<String>> autoCreatedUnits = new HashMap<>();
    private boolean releaseAfterNextDelete;

    public void reset() {
        autoCreatedUnits.clear();
        assignments.clear();
        calls.clear();
        nextId = 1;
        nextFailure = null;
        actor = null;
        blockers.clear();
        profileBlockers.clear();
        profileNames.clear();
        releaseAfterNextDelete = false;
    }

    public void failNext(RuntimeException failure) { nextFailure = failure; }
    public String lastActor() { return actor; }
    public List<String> calls() { return List.copyOf(calls); }
    public void resetCalls() { calls.clear(); }

    public void blockAssignment(long clientId, long assignmentId, List<String> names) {
        blockers.put(blockKey(clientId, assignmentId), List.copyOf(names));
    }

    public void blockAssignmentByProfiles(long clientId, long assignmentId, List<String> names) {
        profileBlockers.put(blockKey(clientId, assignmentId), List.copyOf(names));
        profileNames.put(blockKey(clientId, assignmentId), List.copyOf(names));
    }

    public void releaseBlockersAfterNextDelete() { releaseAfterNextDelete = true; }

    public void addAutoCreatedCheckElements(long clientId, long assignmentId, List<String> unitNames) {
        autoCreatedUnits.put(blockKey(clientId, assignmentId), List.copyOf(unitNames));
    }

    /** Units whose automatically created check element still exists (a blocked removal rolls the deletion back). */
    public List<String> autoCreatedCheckElements(long clientId, long assignmentId) {
        return autoCreatedUnits.getOrDefault(blockKey(clientId, assignmentId), List.of());
    }

    public void removeForCategory(long clientId, long categoryId) {
        Map<Long, List<CategoryTypeAssignment>> scoped = assignments.get(clientId);
        if (scoped != null) scoped.remove(categoryId);
    }

    public void changeBetweenRequests(long clientId, long categoryId, String typeName) {
        List<CategoryTypeAssignment> scoped = assignments.getOrDefault(clientId, Map.of()).getOrDefault(categoryId, List.of());
        for (int index = 0; index < scoped.size(); index++) {
            CategoryTypeAssignment current = scoped.get(index);
            if (current.typeName().key().equals(de.oopexpert.checkit.domain.schema.CheckElementTypeName.lookupKey(typeName))) {
                scoped.set(index, new CategoryTypeAssignment(current.id(), current.typeName(), current.unit(), current.importance(),
                        current.level(), current.version() + 1));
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
    public CategoryTypeAssignment create(long clientId, long categoryId, CheckElementType type, Importance importance,
            Level level, String actor) {
        calls.add("create");
        this.actor = actor;
        failIfRequested();
        List<CategoryTypeAssignment> scoped = scoped(clientId, categoryId);
        if (scoped.stream().anyMatch(item -> item.typeName().key().equals(type.name().key()))) {
            throw new CategoryTypeAlreadyExistsException();
        }
        CategoryTypeAssignment created = new CategoryTypeAssignment(nextId++, type.name(), type.unit(), importance, level, 0);
        scoped.add(created);
        return created;
    }

    @Override
    public CategoryTypeAssignment change(long clientId, CategoryTypeAssignment current, Importance importance, Level level,
            String actor, long expectedVersion) {
        calls.add("change");
        this.actor = actor;
        failIfRequested();
        List<CategoryTypeAssignment> scoped = findById(clientId, current.id());
        if (scoped == null) throw new NotFoundException("CATEGORY_TYPE_NOT_FOUND");
        int index = indexOf(scoped, current.id());
        CategoryTypeAssignment existing = scoped.get(index);
        if (existing.version() != expectedVersion) throw new VersionConflictException();
        CategoryTypeAssignment updated = new CategoryTypeAssignment(existing.id(), existing.typeName(), existing.unit(), importance,
                level, existing.version() + 1);
        scoped.set(index, updated);
        return updated;
    }

    @Override
    public void delete(long clientId, long assignmentId) {
        calls.add("delete");
        failIfRequested();
        List<CategoryTypeAssignment> scoped = findById(clientId, assignmentId);
        if (scoped == null) throw new NotFoundException("CATEGORY_TYPE_NOT_FOUND");
        String key = blockKey(clientId, assignmentId);
        if (blockers.containsKey(key) || profileBlockers.containsKey(key)) {
            if (releaseAfterNextDelete) {
                blockers.remove(key);
                profileBlockers.remove(key);
                profileNames.remove(key);
                releaseAfterNextDelete = false;
            }
            throw new ReferenceRestrictedException();
        }
        autoCreatedUnits.remove(key);
        scoped.removeIf(item -> item.id() == assignmentId);
    }

    @Override
    public List<String> findUnitNamesUsing(long clientId, long assignmentId) {
        calls.add("findUnitNamesUsing");
        failIfRequested();
        return blockers.getOrDefault(blockKey(clientId, assignmentId), List.of());
    }

    @Override
    public List<String> findProfileNamesUsing(long clientId, long assignmentId) {
        calls.add("findProfileNamesUsing");
        failIfRequested();
        return profileNames.getOrDefault(blockKey(clientId, assignmentId), List.of());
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

    private static String blockKey(long clientId, long assignmentId) { return clientId + ":" + assignmentId; }
}
