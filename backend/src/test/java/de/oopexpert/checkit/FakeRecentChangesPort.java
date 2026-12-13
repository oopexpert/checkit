package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.client.RecentChange;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

@Injectable(profiles = "test")
public class FakeRecentChangesPort extends RecentChangesPort {
    private final List<RecentChange> rows = new ArrayList<>();
    private List<Long> lastClientIds = List.of();

    public FakeRecentChangesPort() { }

    public void setRows(List<RecentChange> values) {
        rows.clear();
        rows.addAll(values);
    }

    public List<Long> lastClientIds() { return lastClientIds; }

    @Override
    public List<RecentChange> findLatest(Collection<Long> clientIds) {
        lastClientIds = List.copyOf(clientIds);
        return rows.stream().filter(row -> clientIds.contains(row.clientId())).toList();
    }
}
