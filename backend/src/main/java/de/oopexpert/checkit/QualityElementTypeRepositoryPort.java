package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.profile.QualityElementType;
import de.oopexpert.checkit.domain.profile.QualityElementTypeName;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "port")
public class QualityElementTypeRepositoryPort {
    public QualityElementTypeRepositoryPort() { }

    public List<QualityElementType> findAllByProfile(long clientId, long profileId) { throw new UnsupportedOperationException(); }
    public Optional<QualityElementType> findByNameKey(long clientId, long profileId, String nameKey) {
        throw new UnsupportedOperationException();
    }
    public QualityElementType create(long clientId, long profileId, QualityElementTypeName name, String actor) {
        throw new UnsupportedOperationException();
    }
    public QualityElementType rename(long clientId, long profileId, long typeId, QualityElementTypeName name,
            String actor, long expectedVersion) { throw new UnsupportedOperationException(); }
    public void delete(long clientId, long profileId, long typeId) { throw new UnsupportedOperationException(); }
    public List<String> findQualityElementLabelsUsing(long clientId, long profileId, long typeId) {
        throw new UnsupportedOperationException();
    }
}
