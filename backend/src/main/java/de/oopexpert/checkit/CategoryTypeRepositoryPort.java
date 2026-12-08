package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.CheckElementType;
import de.oopexpert.checkit.domain.Importance;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "port")
public class CategoryTypeRepositoryPort {
    public CategoryTypeRepositoryPort() { }

    public List<CategoryTypeAssignment> findAllByCategory(long clientId, long categoryId) { throw new UnsupportedOperationException(); }
    public Optional<CategoryTypeAssignment> findByTypeNameKey(long clientId, long categoryId, String typeNameKey) {
        throw new UnsupportedOperationException();
    }
    public CategoryTypeAssignment create(long clientId, long categoryId, CheckElementType type, Importance importance, String actor) {
        throw new UnsupportedOperationException();
    }
    public CategoryTypeAssignment changeImportance(long clientId, CategoryTypeAssignment current, Importance importance,
            String actor, long expectedVersion) {
        throw new UnsupportedOperationException();
    }
}
