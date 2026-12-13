package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.schema.CheckElementType;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "port")
public class CheckElementTypeRepositoryPort {
    public CheckElementTypeRepositoryPort() { }
    public CheckElementType create(long clientId, CheckElementTypeName name, String unit, String actor) { throw new UnsupportedOperationException(); }
    public List<CheckElementType> findAllByClient(long clientId) { throw new UnsupportedOperationException(); }
    public Optional<CheckElementType> findByNameKey(long clientId, String nameKey) { throw new UnsupportedOperationException(); }
    public Optional<CheckElementType> findById(long clientId, long typeId) { throw new UnsupportedOperationException(); }
    public CheckElementType update(long clientId, long typeId, CheckElementTypeName name, String unit, String actor, long version) { throw new UnsupportedOperationException(); }

    public void delete(long clientId, long typeId) { throw new UnsupportedOperationException(); }

    /** Future foreign keys to check_element_type must also be reflected in this name lookup. */
    public List<String> findCategoryNamesUsing(long clientId, long typeId) { throw new UnsupportedOperationException(); }
}
