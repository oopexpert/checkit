package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "port")
public class AssignmentLogPort {
    public AssignmentLogPort() { }

    public void insert(AssignmentLogEntry entry) { throw new UnsupportedOperationException(); }
}
