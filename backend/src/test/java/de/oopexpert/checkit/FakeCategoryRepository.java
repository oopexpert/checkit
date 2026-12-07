package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.Category;
import de.oopexpert.checkit.domain.CategoryAlreadyExistsException;
import de.oopexpert.checkit.domain.CategoryName;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Map;
import java.util.HashMap;

@Injectable(profiles = "test")
public class FakeCategoryRepository extends CategoryRepositoryPort {
    private final Map<Long, List<Category>> categories = new HashMap<>();
    private long nextId = 1;
    private RuntimeException nextFailure;
    private String lastActor;
    public String lastActor() { return lastActor; }

    public void reset() { categories.clear(); nextId = 1; nextFailure = null; lastActor = null; }
    public void failNextCreate(RuntimeException failure) { nextFailure = failure; }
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
}
