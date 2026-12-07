package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientAssignmentPort;
import de.oopexpert.checkit.domain.AssignmentChange;
import de.oopexpert.checkit.domain.AssignmentIncompleteException;
import de.oopexpert.checkit.domain.AccessDeniedException;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.FieldConflictException;
import de.oopexpert.checkit.domain.FieldError;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.RightsSetupUnavailableException;
import de.oopexpert.checkit.domain.Username;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;

@Injectable
public class ManagerAssignmentService {
    private final ClientAssignmentPort assignments;
    private final ClientAccessPort access;
    private final AuthenticationPort authentication;
    private final AssignmentLogService logs;

    public ManagerAssignmentService(ClientAssignmentPort assignments, ClientAccessPort access,
            AuthenticationPort authentication, AssignmentLogService logs) {
        this.assignments = assignments;
        this.access = access;
        this.authentication = authentication;
        this.logs = logs;
    }

    public List<String> list(ClientRef ref) {
        return GermanOrder.sort(assignments.managers(ref.id()));
    }

    public List<String> candidates(ClientRef ref) {
        List<String> managers = assignments.managers(ref.id());
        return GermanOrder.sort(assignments.listUsernames().stream()
                .filter(username -> !managers.contains(username)).toList());
    }

    public void assign(ClientRef ref, String rawUsername) {
        String username = Username.normalize(rawUsername);
        if (username.isEmpty()) throw validation("USERNAME_REQUIRED");

        String deniedCode = null;
        AssignmentChange change = null;
        try {
            access.ensureAuthorities();
            access.ensureRegistered(ref.id());
            if (!assignments.userExists(username)) throw validation("USERNAME_UNKNOWN");
            if (assignments.administrators().contains(username)) {
                deniedCode = "ADMINISTRATOR_CANNOT_MANAGE";
            } else {
                if (!assignments.listUsernames().contains(username)) throw validation("USERNAME_UNKNOWN");
                change = assignments.assignManager(ref.id(), username);
            }
        } catch (de.oopexpert.checkit.domain.ValidationException expected) {
            throw expected;
        } catch (RuntimeException failure) {
            if (failure instanceof AccessDeniedException) {
                record(ref, username, de.oopexpert.checkit.domain.AssignmentLogEntry.Outcome.DENIED, "FORBIDDEN");
                throw failure;
            }
            record(ref, username, de.oopexpert.checkit.domain.AssignmentLogEntry.Outcome.FAILED,
                    failureReason(failure));
            throw failure;
        }

        if (deniedCode != null) {
            record(ref, username, de.oopexpert.checkit.domain.AssignmentLogEntry.Outcome.DENIED, deniedCode);
            throw conflict(deniedCode);
        }
        if (change == AssignmentChange.UNCHANGED) throw conflict("ASSIGNMENT_ALREADY_EXISTS");
        record(ref, username, de.oopexpert.checkit.domain.AssignmentLogEntry.Outcome.SUCCESS, null);
    }

    public void revokeManager(ClientRef ref, String rawUsername) {
        String username = Username.normalize(rawUsername);
        AssignmentChange change;
        try {
            access.ensureAuthorities();
            change = assignments.revokeManager(ref.id(), username);
        } catch (RuntimeException failure) {
            if (failure instanceof AccessDeniedException) {
                record(ref, username, de.oopexpert.checkit.domain.AssignmentLogEntry.Outcome.DENIED, "FORBIDDEN",
                        de.oopexpert.checkit.domain.AssignmentLogEntry.Action.REVOKE);
            } else {
                record(ref, username, de.oopexpert.checkit.domain.AssignmentLogEntry.Outcome.FAILED,
                        failureReason(failure), de.oopexpert.checkit.domain.AssignmentLogEntry.Action.REVOKE);
            }
            throw failure;
        }
        if (change == AssignmentChange.UNCHANGED) throw new NotFoundException("ASSIGNMENT_NOT_FOUND");
        record(ref, username, de.oopexpert.checkit.domain.AssignmentLogEntry.Outcome.SUCCESS, null,
                de.oopexpert.checkit.domain.AssignmentLogEntry.Action.REVOKE);
    }

    private void record(ClientRef ref, String username, de.oopexpert.checkit.domain.AssignmentLogEntry.Outcome outcome,
            String reason) {
        record(ref, username, outcome, reason, de.oopexpert.checkit.domain.AssignmentLogEntry.Action.ASSIGN);
    }

    private void record(ClientRef ref, String username, de.oopexpert.checkit.domain.AssignmentLogEntry.Outcome outcome,
            String reason, de.oopexpert.checkit.domain.AssignmentLogEntry.Action action) {
        logs.record(authentication.currentUser().username(), ref.id(), ref.name(), username,
                de.oopexpert.checkit.domain.AssignmentLogEntry.Role.MANAGER,
                action, outcome, reason);
    }

    private static RuntimeException validation(String code) {
        return new de.oopexpert.checkit.domain.ValidationException(List.of(new FieldError("username", code)));
    }

    private static FieldConflictException conflict(String code) {
        return new FieldConflictException(code, List.of(new FieldError("username", code)));
    }

    private static String failureReason(RuntimeException failure) {
        if (failure instanceof AssignmentIncompleteException) return "ASSIGNMENT_INCOMPLETE";
        if (failure instanceof RightsSetupUnavailableException) return "RIGHTS_SETUP_UNAVAILABLE";
        if (failure instanceof NotFoundException notFound && "CLIENT_NOT_FOUND".equals(notFound.code())) {
            return "CLIENT_NOT_FOUND";
        }
        if (failure instanceof de.oopexpert.checkit.domain.UserSelectionUnavailableException || hasSqlCause(failure)) {
            return "SERVICE_UNAVAILABLE";
        }
        return "INTERNAL_ERROR";
    }

    private static boolean hasSqlCause(Throwable failure) {
        Throwable cause = failure.getCause();
        return cause != null && cause != failure
                && (cause.getClass().getName().equals("java.sql.SQLException") || hasSqlCause(cause));
    }

}
