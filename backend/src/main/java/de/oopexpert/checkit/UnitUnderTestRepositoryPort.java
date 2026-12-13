package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.schema.UnitUnderTest;
import de.oopexpert.checkit.domain.schema.UnitUnderTestName;
import java.util.List;
import java.util.Optional;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "port")
public class UnitUnderTestRepositoryPort {
    public UnitUnderTestRepositoryPort() { }
    public List<UnitUnderTest> findAllByClient(long clientId) { throw new UnsupportedOperationException(); }
    public Optional<UnitUnderTest> findByNameKey(long clientId, String nameKey) { throw new UnsupportedOperationException(); }
    public UnitUnderTest create(long clientId, long categoryId, UnitUnderTestName name, String actor) { throw new UnsupportedOperationException(); }
    public UnitUnderTest rename(long clientId, long unitId, UnitUnderTestName name, String actor, long expectedVersion) { throw new UnsupportedOperationException(); }
    public void deleteWithCheckElements(long clientId, long unitId) { throw new UnsupportedOperationException(); }
}
