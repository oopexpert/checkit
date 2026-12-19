package de.oopexpert.checkit.domain.assignment;

import java.time.Instant;

/** Fachliche Momentaufnahme eines Zuordnungsereignisses ohne Zugangsdaten oder Sitzungsinformationen. */
public record AssignmentLogEntry(
        Instant occurredAt,
        String actorUsername,
        Long clientId,
        String clientName,
        String targetUsername,
        Role role,
        Action action,
        Outcome outcome,
        String reason) {

    public enum Role { MANAGER, INSPECTOR, ASSOCIATE }
    public enum Action { ASSIGN, REVOKE }
    public enum Outcome { SUCCESS, DENIED, FAILED }
}
