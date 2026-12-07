package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.Category;
import de.oopexpert.checkit.domain.CategoryAlreadyExistsException;
import de.oopexpert.checkit.domain.CategoryName;
import de.oopexpert.checkit.domain.NotFoundException;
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

    public void reset() { categories.clear(); nextId = 1; nextFailure = null; }
    public void failNextCreate(RuntimeException failure) { nextFailure = failure; }
    @Override public Category create(long clientId, CategoryName name, String actor) {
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
}
