package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.schema.Category;
import de.oopexpert.checkit.domain.schema.CategoryAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Map;
import java.util.HashMap;

@Injectable(profiles = "test")
public class FakeCategoryRepository extends CategoryRepositoryPort {
    private final Map<Long, List<Category>> categories = new HashMap<>();
    private final Map<String, List<String>> blockers = new HashMap<>();
    private final Map<String, List<String>> profileBlockers = new HashMap<>();
    private final Map<String, List<String>> profileNames = new HashMap<>();
    private final List<String> calls = new ArrayList<>();
    private final FakeUnitUnderTestRepository units;
    private final FakeCategoryTypeRepository categoryTypes;
    private long nextId = 1;
    private RuntimeException nextFailure;
    private String lastActor;
    private boolean releaseAfterNextDelete;
    public FakeCategoryRepository(FakeUnitUnderTestRepository units, FakeCategoryTypeRepository categoryTypes) {
        this.units = units;
        this.categoryTypes = categoryTypes;
    }
    public String lastActor() { return lastActor; }
    public List<String> calls() { return List.copyOf(calls); }
    public void resetCalls() { calls.clear(); }

    public void reset() { categories.clear(); blockers.clear(); profileBlockers.clear(); profileNames.clear(); calls.clear(); nextId = 1; nextFailure = null; lastActor = null; releaseAfterNextDelete = false; }
    public void failNextCreate(RuntimeException failure) { nextFailure = failure; }
    public void blockCategory(long clientId, long categoryId, List<String> names) {
        blockers.put(blockKey(clientId, categoryId), List.copyOf(names));
    }
    public void blockCategoryByProfiles(long clientId, long categoryId, List<String> names) {
        profileBlockers.put(blockKey(clientId, categoryId), List.copyOf(names));
        profileNames.put(blockKey(clientId, categoryId), List.copyOf(names));
    }
    public void releaseBlockersAfterNextDelete() { releaseAfterNextDelete = true; }
    public Category create(long clientId, String name, String actor) { return create(clientId, CategoryName.from(name), actor); }
    @Override public Category create(long clientId, CategoryName name, String actor) {
        lastActor = actor;
        if (nextFailure != null) { RuntimeException failure = nextFailure; nextFailure = null; throw failure; }
        if (findByNameKey(clientId, name.key()).isPresent()) throw new CategoryAlreadyExistsException();
        Category created = new Category(nextId++, name, 0);
        categories.computeIfAbsent(clientId, ignored -> new ArrayList<>()).add(created);
        return created;
    }
    @Override public List<Category> findAllByClient(long clientId) { return List.copyOf(categories.getOrDefault(clientId, List.of())); }
    @Override public Optional<Category> findByNameKey(long clientId, String nameKey) {
        calls.add("findByNameKey");
        return findAllByClient(clientId).stream().filter(category -> category.name().key().equals(nameKey)).findFirst();
    }
    @Override public Category rename(long clientId, long categoryId, CategoryName name, String actor, long expectedVersion) {
        lastActor = actor;
        List<Category> scoped = categories.getOrDefault(clientId, List.of());
        int index = -1;
        for (int i = 0; i < scoped.size(); i++) if (scoped.get(i).id() == categoryId) index = i;
        if (index < 0) throw new NotFoundException("CATEGORY_NOT_FOUND");
        Category current = scoped.get(index);
        if (current.version() != expectedVersion) throw new VersionConflictException();
        if (findByNameKey(clientId, name.key()).filter(other -> other.id() != categoryId).isPresent()) throw new CategoryAlreadyExistsException();
        Category updated = new Category(categoryId, name, current.version() + 1);
        scoped.set(index, updated);
        return updated;
    }

    @Override public void deleteWithAssignments(long clientId, long categoryId) {
        calls.add("deleteWithAssignments");
        List<Category> scoped = categories.get(clientId);
        Category found = scoped == null ? null : scoped.stream().filter(category -> category.id() == categoryId).findFirst().orElse(null);
        if (found == null) throw new NotFoundException("CATEGORY_NOT_FOUND");
        List<String> referenced = new ArrayList<>(units.namesUsingCategory(clientId, categoryId));
        referenced.addAll(blockers.getOrDefault(blockKey(clientId, categoryId), List.of()));
        referenced.addAll(profileBlockers.getOrDefault(blockKey(clientId, categoryId), List.of()));
        if (!referenced.isEmpty()) {
            if (releaseAfterNextDelete) {
                blockers.remove(blockKey(clientId, categoryId));
                profileBlockers.remove(blockKey(clientId, categoryId));
                profileNames.remove(blockKey(clientId, categoryId));
                units.removeForCategory(clientId, categoryId);
                releaseAfterNextDelete = false;
            }
            throw new ReferenceRestrictedException();
        }
        scoped.removeIf(category -> category.id() == categoryId);
        categoryTypes.removeForCategory(clientId, categoryId);
    }

    @Override public List<String> findUnitNamesUsing(long clientId, long categoryId) {
        calls.add("findUnitNamesUsing");
        List<String> names = new ArrayList<>(units.namesUsingCategory(clientId, categoryId));
        names.addAll(blockers.getOrDefault(blockKey(clientId, categoryId), List.of()));
        return List.copyOf(names);
    }

    @Override public List<String> findProfileNamesUsing(long clientId, long categoryId) {
        calls.add("findProfileNamesUsing");
        return profileNames.getOrDefault(blockKey(clientId, categoryId), List.of());
    }

    private static String blockKey(long clientId, long categoryId) { return clientId + ":" + categoryId; }
}
