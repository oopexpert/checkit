package de.oopexpert.checkit;

import de.oopexpert.oopdi.annotation.Injectable;
import de.oopexpert.checkit.domain.client.RecentChange;
import java.util.Collection;
import java.util.List;

@Injectable(profiles = "port")
public class RecentChangesPort {
    public RecentChangesPort() { }

    public List<RecentChange> findLatest(Collection<Long> clientIds) { throw new UnsupportedOperationException(); }
}
