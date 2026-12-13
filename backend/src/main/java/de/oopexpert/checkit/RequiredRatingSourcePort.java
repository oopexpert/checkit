package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "port")
public class RequiredRatingSourcePort {
    public RequiredRatingSourcePort() { }

    public RequiredRatingSource load(long clientId, long profileId) { throw new UnsupportedOperationException(); }
}
