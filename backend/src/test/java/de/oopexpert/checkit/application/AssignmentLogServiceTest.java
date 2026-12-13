package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AssignmentLogPort;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Action;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Outcome;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Role;
import de.oopexpert.checkit.support.LogCapture;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class AssignmentLogServiceTest {
    private final List<AssignmentLogEntry> entries = new ArrayList<>();

    @Test
    void recordsSuccessDeniedAndFailedWithAllFields() {
        AssignmentLogService service = service();

        service.record("security_admin", 17L, "Acme", "manager", Role.MANAGER, Action.ASSIGN, Outcome.SUCCESS, null);
        service.record("manager", 17L, "Acme", "inspector", Role.INSPECTOR, Action.REVOKE, Outcome.DENIED,
                "INSPECTOR_VIA_MANAGER");
        service.record("security_admin", null, "Unknown", "inspector", Role.INSPECTOR, Action.ASSIGN, Outcome.FAILED,
                "RIGHTS_SETUP_UNAVAILABLE");

        assertEquals(3, entries.size());
        assertEquals(new Expected("security_admin", 17L, "Acme", "manager", Role.MANAGER, Action.ASSIGN,
                Outcome.SUCCESS, null), expected(entries.get(0)));
        assertEquals(new Expected("manager", 17L, "Acme", "inspector", Role.INSPECTOR, Action.REVOKE,
                Outcome.DENIED, "INSPECTOR_VIA_MANAGER"), expected(entries.get(1)));
        assertEquals(new Expected("security_admin", null, "Unknown", "inspector", Role.INSPECTOR, Action.ASSIGN,
                Outcome.FAILED, "RIGHTS_SETUP_UNAVAILABLE"), expected(entries.get(2)));
        entries.forEach(entry -> assertNotNull(entry.occurredAt()));
    }

    @Test
    void entryHoldsNoSecrets() {
        service().record("manager", 17L, "Acme", "inspector", Role.INSPECTOR, Action.ASSIGN, Outcome.SUCCESS, null);

        String stored = entries.getFirst().toString();
        assertTrue(stored.contains("manager"));
        assertTrue(stored.contains("Acme"));
        assertFalse(stored.contains("password"));
        assertFalse(stored.contains("token"));
        assertFalse(stored.contains("session"));
    }

    @Test
    void writeFailureIsLoggedAndDoesNotChangeOutcome() {
        AssignmentLogPort failing = new AssignmentLogPort() {
            @Override
            public void insert(AssignmentLogEntry entry) {
                throw new IllegalStateException("sensitive-database-detail");
            }
        };

        try (LogCapture logs = new LogCapture()) {
            new AssignmentLogService(failing).record("manager", 17L, "Acme", "inspector", Role.INSPECTOR,
                    Action.ASSIGN, Outcome.SUCCESS, null);
            assertTrue(logs.text().contains("Assignment log write failed"));
            assertTrue(logs.text().contains("java.lang.IllegalStateException"));
            assertFalse(logs.text().contains("sensitive-database-detail"));
        }
    }

    private AssignmentLogService service() {
        return new AssignmentLogService(new AssignmentLogPort() {
            @Override
            public void insert(AssignmentLogEntry entry) {
                entries.add(entry);
            }
        });
    }

    private static Expected expected(AssignmentLogEntry entry) {
        return new Expected(entry.actorUsername(), entry.clientId(), entry.clientName(), entry.targetUsername(),
                entry.role(), entry.action(), entry.outcome(), entry.reason());
    }

    private record Expected(String actor, Long clientId, String client, String target, Role role, Action action,
            Outcome outcome, String reason) { }
}
