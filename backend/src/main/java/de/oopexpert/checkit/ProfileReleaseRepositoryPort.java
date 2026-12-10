package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.NothingToReleaseException;
import de.oopexpert.checkit.domain.ProfileRelease;
import de.oopexpert.checkit.domain.ReleaseConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.Map;
import java.util.Optional;

@Injectable(profiles = "port")
public class ProfileReleaseRepositoryPort {
    public ProfileReleaseRepositoryPort() { }

    /** @throws NotFoundException when the profile does not belong to the client; @throws NothingToReleaseException when it already has a release; @throws ReleaseConflictException when a concurrent release conflicts. */
    public ProfileRelease freeze(long clientId, long profileId, String actor) { throw new UnsupportedOperationException(); }

    /** @throws NotFoundException when the profile does not belong to the client. */
    public Optional<ProfileRelease> findCurrent(long clientId, long profileId) { throw new UnsupportedOperationException(); }

    public Map<Long, Integer> findCurrentNumbers(long clientId) { throw new UnsupportedOperationException(); }
}
