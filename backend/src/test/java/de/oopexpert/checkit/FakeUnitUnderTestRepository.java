package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.UnitUnderTest;
import de.oopexpert.checkit.domain.UnitUnderTestAlreadyExistsException;
import de.oopexpert.checkit.domain.UnitUnderTestName;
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
    private long nextId = 1;
    private RuntimeException nextFailure;
    private String actor;
    public void reset() { units.clear(); categoryNames.clear(); nextId = 1; nextFailure = null; actor = null; }
    public void setCategoryName(long categoryId, String name) { categoryNames.put(categoryId, name); }
    public void failNextCreate(RuntimeException failure) { nextFailure = failure; }
    public String lastActor() { return actor; }
    @Override public List<UnitUnderTest> findAllByClient(long clientId) { return List.copyOf(units.getOrDefault(clientId, List.of())); }
    @Override public Optional<UnitUnderTest> findByNameKey(long clientId, String nameKey) {
        return findAllByClient(clientId).stream().filter(unit -> unit.name().key().equals(nameKey)).findFirst();
    }
    @Override public UnitUnderTest create(long clientId, long categoryId, UnitUnderTestName name, String actor) {
        this.actor = actor;
        if (nextFailure != null) { RuntimeException failure = nextFailure; nextFailure = null; throw failure; }
        if (findByNameKey(clientId, name.key()).isPresent()) throw new UnitUnderTestAlreadyExistsException();
        UnitUnderTest created = new UnitUnderTest(nextId++, name, categoryNames.getOrDefault(categoryId, "Kategorie"), 0);
        units.computeIfAbsent(clientId, ignored -> new ArrayList<>()).add(created);
        return created;
    }
}
