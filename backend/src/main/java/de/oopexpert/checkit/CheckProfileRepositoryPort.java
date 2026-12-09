package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.CheckProfile;
import de.oopexpert.checkit.domain.CheckProfileName;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "port")
public class CheckProfileRepositoryPort {
    public CheckProfileRepositoryPort() { }

    public List<CheckProfile> findAllByClient(long clientId) { throw new UnsupportedOperationException(); }
    public Optional<CheckProfile> findByNameKey(long clientId, String nameKey) { throw new UnsupportedOperationException(); }
    public CheckProfile create(long clientId, CheckProfileName name, String actor) { throw new UnsupportedOperationException(); }
    public CheckProfile rename(long clientId, long profileId, CheckProfileName name, String actor, long expectedVersion) {
        throw new UnsupportedOperationException();
    }
    /** Deletes profile and quality data atomically; unexpected 23001/23503 causes rollback and HTTP 500 (E4 maps it to PROFILE_IN_USE). */
    public void deleteWithQualityData(long clientId, long profileId) { throw new UnsupportedOperationException(); }
}
