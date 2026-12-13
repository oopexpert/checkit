package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.UUID;

@Injectable(profiles = "port")
public class ReleaseRequiredRatingSourcePort {
    public ReleaseRequiredRatingSourcePort() { }

    /** Loads the immutable snapshot attached to a tenant- and owner-visible check. */
    public RequiredRatingSource load(long clientId, UUID checkId, String owner) { throw new UnsupportedOperationException(); }
}
