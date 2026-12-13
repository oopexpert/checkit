package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.schema.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.schema.CheckElement;
import de.oopexpert.checkit.domain.schema.DefaultQuantity;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "port")
public class CheckElementRepositoryPort {
    public CheckElementRepositoryPort() { }

    public List<CheckElement> findAllByUnit(long clientId, long unitId) { throw new UnsupportedOperationException(); }
    public Optional<CheckElement> findByTypeNameKey(long clientId, long unitId, String typeNameKey) {
        throw new UnsupportedOperationException();
    }
    public CheckElement create(long clientId, long unitId, CategoryTypeAssignment assignment, DefaultQuantity defaultQuantity, String actor) {
        throw new UnsupportedOperationException();
    }
    public CheckElement changeDefaultQuantity(long clientId, CheckElement current, DefaultQuantity defaultQuantity, String actor, long expectedVersion) {
        throw new UnsupportedOperationException();
    }
    public void delete(long clientId, long checkElementId) { throw new UnsupportedOperationException(); }
}
