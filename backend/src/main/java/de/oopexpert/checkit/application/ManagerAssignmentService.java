package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientAssignmentPort;
import de.oopexpert.checkit.domain.assignment.AssignmentChange;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.identity.Username;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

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
        if (username.isEmpty()) throw validation(ErrorCodes.USERNAME_REQUIRED);

        String deniedCode = null;
        AssignmentChange change = null;
        try {
            access.ensureAuthorities();
            access.ensureRegistered(ref.id());
            if (!assignments.userExists(username)) throw validation(ErrorCodes.USERNAME_UNKNOWN);
            if (assignments.administrators().contains(username)) {
                deniedCode = ErrorCodes.ADMINISTRATOR_CANNOT_MANAGE;
            } else {
                if (!assignments.listUsernames().contains(username)) throw validation(ErrorCodes.USERNAME_UNKNOWN);
                change = assignments.assignManager(ref.id(), username);
            }
        } catch (de.oopexpert.checkit.domain.shared.ValidationException expected) {
            throw expected;
        } catch (RuntimeException failure) {
            if (failure instanceof AccessDeniedException) {
                record(ref, username, de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Outcome.DENIED, ErrorCodes.FORBIDDEN);
                throw failure;
            }
            record(ref, username, de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Outcome.FAILED,
                    AssignmentFailureReason.of(failure));
            throw failure;
        }

        if (deniedCode != null) {
            record(ref, username, de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Outcome.DENIED, deniedCode);
            throw conflict(deniedCode);
        }
        if (change == AssignmentChange.UNCHANGED) throw conflict(ErrorCodes.ASSIGNMENT_ALREADY_EXISTS);
        record(ref, username, de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Outcome.SUCCESS, null);
    }

    public void revokeManager(ClientRef ref, String rawUsername) {
        String username = Username.normalize(rawUsername);
        AssignmentChange change;
        try {
            access.ensureAuthorities();
            change = assignments.revokeManager(ref.id(), username);
        } catch (RuntimeException failure) {
            if (failure instanceof AccessDeniedException) {
                record(ref, username, de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Outcome.DENIED, ErrorCodes.FORBIDDEN,
                        de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Action.REVOKE);
            } else {
                record(ref, username, de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Outcome.FAILED,
                        AssignmentFailureReason.of(failure), de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Action.REVOKE);
            }
            throw failure;
        }
        if (change == AssignmentChange.UNCHANGED) throw new NotFoundException(ErrorCodes.ASSIGNMENT_NOT_FOUND);
        record(ref, username, de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Outcome.SUCCESS, null,
                de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Action.REVOKE);
    }

    private void record(ClientRef ref, String username, de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Outcome outcome,
            String reason) {
        record(ref, username, outcome, reason, de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Action.ASSIGN);
    }

    private void record(ClientRef ref, String username, de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Outcome outcome,
            String reason, de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Action action) {
        logs.record(authentication.currentUser().username(), ref.id(), ref.name(), username,
                de.oopexpert.checkit.domain.assignment.AssignmentLogEntry.Role.MANAGER,
                action, outcome, reason);
    }

    private static RuntimeException validation(String code) {
        return new de.oopexpert.checkit.domain.shared.ValidationException(List.of(new FieldError("username", code)));
    }

    private static FieldConflictException conflict(String code) {
        return new FieldConflictException(code, List.of(new FieldError("username", code)));
    }

}
