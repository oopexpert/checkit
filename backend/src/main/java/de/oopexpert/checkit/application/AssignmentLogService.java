package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AssignmentLogPort;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Action;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Outcome;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Role;
import de.oopexpert.oopdi.annotation.Injectable;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Best-effort-Protokollierung: der Protokollspeicher darf das fachliche Zuordnungsergebnis nicht veraendern. */
@Injectable
public class AssignmentLogService {
    private static final Logger LOG = LoggerFactory.getLogger(AssignmentLogService.class);

    private final AssignmentLogPort assignmentLog;

    public AssignmentLogService(AssignmentLogPort assignmentLog) {
        this.assignmentLog = assignmentLog;
    }

    public void record(String actorUsername, Long clientId, String clientName, String targetUsername,
            Role role, Action action, Outcome outcome, String reason) {
        AssignmentLogEntry entry = new AssignmentLogEntry(Instant.now(), actorUsername, clientId, clientName,
                targetUsername, role, action, outcome, reason);
        try {
            assignmentLog.insert(entry);
        } catch (RuntimeException failure) {
            LOG.error("Assignment log write failed ({})", failure.getClass().getName());
        }
    }
}
