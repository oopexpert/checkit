package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.schema.UnitUnderTest;
import de.oopexpert.checkit.domain.schema.UnitUnderTestAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.UnitUnderTestName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Injectable(profiles = "test")
public class FakeUnitUnderTestRepository extends UnitUnderTestRepositoryPort {
    private final Map<Long, List<UnitUnderTest>> units = new HashMap<>();
    private final Map<Long, String> categoryNames = new HashMap<>();
    private final List<String> calls = new ArrayList<>();
    private final FakeCheckElementRepository checkElements;
    private long nextId = 1;
    private RuntimeException nextFailure;
    private String actor;
    public FakeUnitUnderTestRepository(FakeCheckElementRepository checkElements) { this.checkElements = checkElements; }
    public void reset() { units.clear(); categoryNames.clear(); calls.clear(); nextId = 1; nextFailure = null; actor = null; }
    public List<String> calls() { return List.copyOf(calls); }
    public void resetCalls() { calls.clear(); }
    public void setCategoryName(long categoryId, String name) { categoryNames.put(categoryId, name); }
    public List<String> namesUsingCategory(long clientId, long categoryId) {
        return units.getOrDefault(clientId, List.of()).stream().filter(unit -> unit.categoryId() == categoryId)
                .map(unit -> unit.name().value()).toList();
    }
    public void removeForCategory(long clientId, long categoryId) {
        List<UnitUnderTest> scoped = units.get(clientId);
        if (scoped == null) return;
        List<Long> removed = scoped.stream().filter(unit -> unit.categoryId() == categoryId).map(UnitUnderTest::id).toList();
        scoped.removeIf(unit -> unit.categoryId() == categoryId);
        removed.forEach(unitId -> checkElements.deleteForUnit(clientId, unitId));
    }
    public void failNextCreate(RuntimeException failure) { nextFailure = failure; }
    public String lastActor() { return actor; }
    public void changeBetweenRequests(long clientId, String name) {
        List<UnitUnderTest> scoped = units.getOrDefault(clientId, List.of());
        for (int i = 0; i < scoped.size(); i++) {
            UnitUnderTest current = scoped.get(i);
            if (current.name().key().equals(UnitUnderTestName.lookupKey(name))) {
                 scoped.set(i, new UnitUnderTest(current.id(), current.name(), current.categoryId(), current.categoryName(), current.version() + 1));
                return;
            }
        }
    }
    @Override public List<UnitUnderTest> findAllByClient(long clientId) { return List.copyOf(units.getOrDefault(clientId, List.of())); }
    @Override public Optional<UnitUnderTest> findByNameKey(long clientId, String nameKey) {
        calls.add("findByNameKey");
        return findAllByClient(clientId).stream().filter(unit -> unit.name().key().equals(nameKey)).findFirst();
    }
    @Override public UnitUnderTest create(long clientId, long categoryId, UnitUnderTestName name, String actor) {
        this.actor = actor;
        if (nextFailure != null) { RuntimeException failure = nextFailure; nextFailure = null; throw failure; }
        if (findByNameKey(clientId, name.key()).isPresent()) throw new UnitUnderTestAlreadyExistsException();
        UnitUnderTest created = new UnitUnderTest(nextId++, name, categoryId, categoryNames.getOrDefault(categoryId, "Kategorie"), 0);
        units.computeIfAbsent(clientId, ignored -> new ArrayList<>()).add(created);
        return created;
    }
    @Override public UnitUnderTest rename(long clientId, long unitId, UnitUnderTestName name, String actor, long expectedVersion) {
        this.actor = actor;
        if (nextFailure != null) { RuntimeException failure = nextFailure; nextFailure = null; throw failure; }
        List<UnitUnderTest> scoped = units.getOrDefault(clientId, List.of());
        int index = -1;
        for (int i = 0; i < scoped.size(); i++) if (scoped.get(i).id() == unitId) index = i;
        if (index < 0) throw new NotFoundException("UNIT_UNDER_TEST_NOT_FOUND");
        UnitUnderTest current = scoped.get(index);
        if (current.version() != expectedVersion) throw new VersionConflictException();
        if (findByNameKey(clientId, name.key()).filter(other -> other.id() != unitId).isPresent())
            throw new UnitUnderTestAlreadyExistsException();
        UnitUnderTest updated = new UnitUnderTest(unitId, name, current.categoryId(), current.categoryName(), current.version() + 1);
        scoped.set(index, updated);
        return updated;
    }
    @Override public void deleteWithCheckElements(long clientId, long unitId) {
        calls.add("deleteWithCheckElements");
        List<UnitUnderTest> scoped = units.get(clientId);
        if (scoped == null) throw new NotFoundException("UNIT_UNDER_TEST_NOT_FOUND");
        boolean removed = scoped.removeIf(unit -> unit.id() == unitId);
        if (!removed) throw new NotFoundException("UNIT_UNDER_TEST_NOT_FOUND");
        checkElements.deleteForUnit(clientId, unitId);
    }
}
