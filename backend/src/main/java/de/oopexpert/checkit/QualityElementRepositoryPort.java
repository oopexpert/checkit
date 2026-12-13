package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.profile.QualityElement;
import de.oopexpert.checkit.domain.profile.QualityElementMatrix;
import de.oopexpert.checkit.domain.profile.QualityElementTypeName;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;

@Injectable(profiles = "port")
/** Add new foreign-key constraint names here when updating JdbcQualityElementRepository.mapCreateFailure. */
public class QualityElementRepositoryPort {
    public QualityElementRepositoryPort() { }

    public QualityElementMatrix readMatrix(long clientId, long profileId) { throw new UnsupportedOperationException(); }

    public QualityElement create(long clientId, long profileId, QualityElementTypeName qualityElementType,
            String categoryName, String checkElementTypeName, String actor) {
        throw new UnsupportedOperationException();
    }
    public void delete(long clientId, long profileId, String categoryName, String checkElementTypeName,
            QualityElementTypeName qualityElementType) { throw new UnsupportedOperationException(); }
    public long countByProfile(long clientId, long profileId) { throw new UnsupportedOperationException(); }
    public List<QualityElement> findAllByProfile(long clientId, long profileId) { throw new UnsupportedOperationException(); }
}
