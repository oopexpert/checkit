package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.profile.CheckProfile;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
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
    /** Deletes profile and quality data atomically under the profile lock; unexpected 23001/23503 causes rollback and HTTP 500.
     * @throws de.oopexpert.checkit.domain.shared.NotFoundException when the profile does not belong to the client;
     * @throws de.oopexpert.checkit.domain.release.ProfileReleasedException when the profile was ever released (nothing is changed). */
    public void deleteWithQualityData(long clientId, long profileId) { throw new UnsupportedOperationException(); }
}
