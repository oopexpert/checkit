package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.Category;
import de.oopexpert.checkit.domain.CategoryName;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "port")
public class CategoryRepositoryPort {
    public CategoryRepositoryPort() { }

    public Category create(long clientId, CategoryName name, String actor) { throw new UnsupportedOperationException(); }
    public List<Category> findAllByClient(long clientId) { throw new UnsupportedOperationException(); }
    public Optional<Category> findByNameKey(long clientId, String nameKey) { throw new UnsupportedOperationException(); }
    public Category rename(long clientId, long categoryId, CategoryName name, String actor, long expectedVersion) { throw new UnsupportedOperationException(); }
}
