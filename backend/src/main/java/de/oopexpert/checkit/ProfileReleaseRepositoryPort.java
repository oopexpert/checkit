package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.release.DraftChangedException;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.release.NothingToReleaseException;
import de.oopexpert.checkit.domain.release.ProfileRelease;
import de.oopexpert.checkit.domain.release.ProfileReleaseStatus;
import de.oopexpert.checkit.domain.release.ReleaseConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.Map;
import java.util.Optional;

@Injectable(profiles = "port")
public class ProfileReleaseRepositoryPort {
    public ProfileReleaseRepositoryPort() { }

    /** @throws NotFoundException when the profile does not belong to the client. */
    public ProfileReleaseStatus status(long clientId, long profileId) { throw new UnsupportedOperationException(); }

    /** @throws NotFoundException when the profile does not belong to the client; @throws NothingToReleaseException when unchanged; @throws DraftChangedException when the viewed draft is stale; @throws ReleaseConflictException when a concurrent release conflicts. */
    public ProfileRelease freeze(long clientId, long profileId, String actor, String changeToken) { throw new UnsupportedOperationException(); }

    /** Compatibility helper for existing internal integrations and tests. */
    public ProfileRelease freeze(long clientId, long profileId, String actor) {
        return freeze(clientId, profileId, actor, status(clientId, profileId).changeToken());
    }

    /** @throws NotFoundException when the profile does not belong to the client. */
    public Optional<ProfileRelease> findCurrent(long clientId, long profileId) { throw new UnsupportedOperationException(); }

    /** Whether the current immutable profile release contains at least one necessary rating. */
    public boolean hasRequiredRatings(long clientId, long profileId) { throw new UnsupportedOperationException(); }

    public Map<Long, Integer> findCurrentNumbers(long clientId) { throw new UnsupportedOperationException(); }

    /** Current release (number, date) per profile id of the client; profiles never released are absent. */
    public Map<Long, ProfileRelease> findCurrentReleases(long clientId) { throw new UnsupportedOperationException(); }
}
