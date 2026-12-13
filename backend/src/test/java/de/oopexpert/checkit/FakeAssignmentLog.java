package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.List;

@Injectable(profiles = "test")
public class FakeAssignmentLog extends AssignmentLogPort {
    private final List<AssignmentLogEntry> entries = new ArrayList<>();

    @Override
    public void insert(AssignmentLogEntry entry) {
        entries.add(entry);
    }

    public List<AssignmentLogEntry> entries() {
        return List.copyOf(entries);
    }
}
