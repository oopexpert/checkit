package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.schema.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.schema.CheckElement;
import de.oopexpert.checkit.domain.schema.CheckElementAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.DefaultQuantity;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Injectable(profiles = "test")
public class FakeCheckElementRepository extends CheckElementRepositoryPort {
    private final Map<Long, Map<Long, List<CheckElement>>> values = new HashMap<>();
    private final List<String> calls = new ArrayList<>();
    /** Ids of rows created by the implicit follow-up of an inspector; every manager maintenance makes a row manual. */
    private final Set<Long> autoCreated = new HashSet<>();
    private long nextId = 1;
    private RuntimeException nextFailure;
    private String actor;

    public void reset() {
        values.clear();
        calls.clear();
        autoCreated.clear();
        nextId = 1;
        nextFailure = null;
        actor = null;
    }

    public void failNext(RuntimeException failure) { nextFailure = failure; }
    public String lastActor() { return actor; }
    public List<String> calls() { return List.copyOf(calls); }
    public boolean isAutoCreated(long checkElementId) { return autoCreated.contains(checkElementId); }

    /**
     * Mirrors the upsert of the persistence adapter for the manager side: a missing row is created with the actor as
     * creator and marked automatic; an existing row only gets the new default quantity (no version change, marker kept).
     */
    public CheckElement followUp(long clientId, long unitId, CategoryTypeAssignment assignment, BigDecimal quantity, String actor) {
        calls.add("followUp");
        List<CheckElement> scoped = scoped(clientId, unitId);
        int index = scoped.stream().map(value -> value.typeName().key()).toList().indexOf(assignment.typeName().key());
        if (index >= 0) {
            CheckElement existing = scoped.get(index);
            CheckElement updated = new CheckElement(existing.id(), existing.typeName(), existing.unit(),
                    DefaultQuantity.rehydrate(quantity), existing.version());
            scoped.set(index, updated);
            return updated;
        }
        this.actor = actor;
        CheckElement created = new CheckElement(nextId++, assignment.typeName(), assignment.unit(), DefaultQuantity.rehydrate(quantity), 0);
        scoped.add(created);
        autoCreated.add(created.id());
        return created;
    }

    public void changeBetweenRequests(long clientId, long unitId, String typeName) {
        List<CheckElement> scoped = values.getOrDefault(clientId, Map.of()).getOrDefault(unitId, List.of());
        for (int index = 0; index < scoped.size(); index++) {
            CheckElement current = scoped.get(index);
            if (current.typeName().key().equals(de.oopexpert.checkit.domain.schema.CheckElementTypeName.lookupKey(typeName))) {
                scoped.set(index, new CheckElement(current.id(), current.typeName(), current.unit(), current.defaultQuantity(), current.version() + 1));
                return;
            }
        }
    }

    @Override public List<CheckElement> findAllByUnit(long clientId, long unitId) {
        calls.add("findAllByUnit");
        failIfRequested();
        return List.copyOf(values.getOrDefault(clientId, Map.of()).getOrDefault(unitId, List.of()));
    }

    @Override public Optional<CheckElement> findByTypeNameKey(long clientId, long unitId, String typeNameKey) {
        calls.add("findByTypeNameKey");
        failIfRequested();
        return allWithoutRecording(clientId, unitId).stream().filter(value -> value.typeName().key().equals(typeNameKey)).findFirst();
    }

    @Override public CheckElement create(long clientId, long unitId, CategoryTypeAssignment assignment, DefaultQuantity defaultQuantity, String actor) {
        calls.add("create");
        this.actor = actor;
        failIfRequested();
        List<CheckElement> scoped = scoped(clientId, unitId);
        if (scoped.stream().anyMatch(value -> value.typeName().key().equals(assignment.typeName().key()))) {
            throw new CheckElementAlreadyExistsException();
        }
        CheckElement created = new CheckElement(nextId++, assignment.typeName(), assignment.unit(), defaultQuantity, 0);
        scoped.add(created);
        return created;
    }

    @Override public CheckElement changeDefaultQuantity(long clientId, CheckElement current, DefaultQuantity defaultQuantity, String actor, long expectedVersion) {
        calls.add("changeDefaultQuantity");
        this.actor = actor;
        failIfRequested();
        List<CheckElement> scoped = findById(clientId, current.id());
        if (scoped == null) throw new NotFoundException("CHECK_ELEMENT_NOT_FOUND");
        int index = indexOf(scoped, current.id());
        CheckElement existing = scoped.get(index);
        if (existing.version() != expectedVersion) throw new VersionConflictException();
        CheckElement updated = new CheckElement(existing.id(), existing.typeName(), existing.unit(), defaultQuantity, existing.version() + 1);
        scoped.set(index, updated);
        autoCreated.remove(existing.id());
        return updated;
    }

    @Override public void delete(long clientId, long checkElementId) {
        calls.add("delete");
        failIfRequested();
        List<CheckElement> scoped = findById(clientId, checkElementId);
        if (scoped == null) throw new NotFoundException("CHECK_ELEMENT_NOT_FOUND");
        scoped.removeIf(value -> value.id() == checkElementId);
        autoCreated.remove(checkElementId);
    }

    public void deleteForUnit(long clientId, long unitId) {
        calls.add("deleteForUnit");
        Map<Long, List<CheckElement>> clientValues = values.get(clientId);
        if (clientValues != null) clientValues.remove(unitId);
    }

    private List<CheckElement> allWithoutRecording(long clientId, long unitId) {
        return values.getOrDefault(clientId, Map.of()).getOrDefault(unitId, List.of());
    }

    private List<CheckElement> scoped(long clientId, long unitId) {
        return values.computeIfAbsent(clientId, ignored -> new HashMap<>()).computeIfAbsent(unitId, ignored -> new ArrayList<>());
    }

    private List<CheckElement> findById(long clientId, long id) {
        return values.getOrDefault(clientId, Map.of()).values().stream().filter(items -> indexOf(items, id) >= 0).findFirst().orElse(null);
    }

    private static int indexOf(List<CheckElement> items, long id) {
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
