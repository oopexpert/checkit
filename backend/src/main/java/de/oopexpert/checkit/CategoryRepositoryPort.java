package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.schema.Category;
import de.oopexpert.checkit.domain.schema.CategoryName;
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
    public void deleteWithAssignments(long clientId, long categoryId) { throw new UnsupportedOperationException(); }
    /** Returns all referencing unit names; additional foreign keys to category require updating this lookup. */
    public List<String> findUnitNamesUsing(long clientId, long categoryId) { throw new UnsupportedOperationException(); }
    /** Future foreign keys to category assignments must also be reflected in this lookup. */
    public List<String> findProfileNamesUsing(long clientId, long categoryId) { throw new UnsupportedOperationException(); }
}
