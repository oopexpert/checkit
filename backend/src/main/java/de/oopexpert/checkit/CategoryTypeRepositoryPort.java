package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.schema.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.schema.CheckElementType;
import de.oopexpert.checkit.domain.schema.Importance;
import de.oopexpert.checkit.domain.schema.Level;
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
    public CategoryTypeAssignment create(long clientId, long categoryId, CheckElementType type, Importance importance,
            Level level, String actor) {
        throw new UnsupportedOperationException();
    }
    public CategoryTypeAssignment change(long clientId, CategoryTypeAssignment current, Importance importance, Level level,
            String actor, long expectedVersion) {
        throw new UnsupportedOperationException();
    }

    public void delete(long clientId, long assignmentId) { throw new UnsupportedOperationException(); }

    /** Future foreign keys to categorized_check_element_type must also be reflected in this name lookup. */
    public List<String> findUnitNamesUsing(long clientId, long assignmentId) { throw new UnsupportedOperationException(); }
    /** Future foreign keys to categorized_check_element_type must also be reflected in this lookup. */
    public List<String> findProfileNamesUsing(long clientId, long assignmentId) { throw new UnsupportedOperationException(); }
}
