package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.CheckElement;
import de.oopexpert.checkit.domain.MaxValue;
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
    public CheckElement create(long clientId, long unitId, CategoryTypeAssignment assignment, MaxValue maxValue, String actor) {
        throw new UnsupportedOperationException();
    }
    public CheckElement changeMaxValue(long clientId, CheckElement current, MaxValue maxValue, String actor, long expectedVersion) {
        throw new UnsupportedOperationException();
    }
    public void delete(long clientId, long checkElementId) { throw new UnsupportedOperationException(); }
}
