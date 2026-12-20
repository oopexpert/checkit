package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAssignmentPort;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.assignment.AssignmentChange;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.identity.Username;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Set;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class InspectorAssignmentService {
    private final ClientAssignmentPort assignments;
    private final AuthenticationPort authentication;
    private final AssignmentLogService logs;

    public InspectorAssignmentService(ClientAssignmentPort assignments, AuthenticationPort authentication,
            AssignmentLogService logs) {
        this.assignments = assignments;
        this.authentication = authentication;
        this.logs = logs;
    }

    public List<InspectorView> list(ClientRef ref) {
        List<String> managers = assignments.managers(ref.id());
        Set<String> managerNames = Set.copyOf(managers);
        Set<String> explicitInspectors = Set.copyOf(assignments.inspectors(ref.id()));
        return assignments.inspectRightHolders(ref.id()).stream()
                .map(username -> new InspectorView(username,
                        explicitInspectors.contains(username) ? ClientRole.INSPECTOR : ClientRole.MANAGER,
                        managerNames.contains(username)))
                .sorted(GermanOrder.comparator(InspectorView::username))
                .toList();
    }

    public List<String> candidates(ClientRef ref) {
        Set<String> assigned = Set.copyOf(assignments.inspectors(ref.id()));
        Set<String> managers = Set.copyOf(assignments.managers(ref.id()));
        return GermanOrder.sort(assignments.associates(ref.id()).stream()
                .filter(username -> !managers.contains(username))
                .filter(username -> !assigned.contains(username)).toList());
    }

    public void assign(ClientRef ref, String rawUsername) {
        String username = Username.normalize(rawUsername);
        if (username.isEmpty()) throw validation(ErrorCodes.USERNAME_REQUIRED);

        AssignmentChange change;
        try {
            change = assignments.assignInspector(ref.id(), username);
        } catch (FieldConflictException conflict) {
            if (conflict.code().equals(ErrorCodes.ASSOCIATE_REQUIRED) || conflict.code().equals(ErrorCodes.INSPECTOR_VIA_MANAGER)) {
                record(ref, username, AssignmentLogEntry.Outcome.DENIED, conflict.code());
            } else {
                record(ref, username, AssignmentLogEntry.Outcome.FAILED, AssignmentFailureReason.of(conflict));
            }
            throw conflict;
        } catch (ValidationException expected) {
            throw expected;
        } catch (RuntimeException failure) {
            if (failure instanceof AccessDeniedException) {
                record(ref, username, AssignmentLogEntry.Outcome.DENIED, ErrorCodes.FORBIDDEN);
            } else {
                record(ref, username, AssignmentLogEntry.Outcome.FAILED, AssignmentFailureReason.of(failure));
            }
            throw failure;
        }
        if (change == AssignmentChange.UNCHANGED) throw conflict(ErrorCodes.ASSIGNMENT_ALREADY_EXISTS);
        record(ref, username, AssignmentLogEntry.Outcome.SUCCESS, null);
    }

    public void revokeInspector(ClientRef ref, String rawUsername) {
        String username = Username.normalize(rawUsername);
        AssignmentChange change;
        try {
            change = assignments.revokeInspector(ref.id(), username);
        } catch (FieldConflictException expected) {
            if (expected.code().equals(ErrorCodes.INSPECTOR_VIA_MANAGER)) {
                record(ref, username, AssignmentLogEntry.Action.REVOKE, AssignmentLogEntry.Outcome.DENIED,
                        expected.code());
            } else {
                record(ref, username, AssignmentLogEntry.Action.REVOKE, AssignmentLogEntry.Outcome.FAILED,
                        AssignmentFailureReason.of(expected));
            }
            throw expected;
        } catch (RuntimeException failure) {
            if (failure instanceof AccessDeniedException) {
                record(ref, username, AssignmentLogEntry.Action.REVOKE, AssignmentLogEntry.Outcome.DENIED,
                        ErrorCodes.FORBIDDEN);
            } else {
                record(ref, username, AssignmentLogEntry.Action.REVOKE, AssignmentLogEntry.Outcome.FAILED,
                        AssignmentFailureReason.of(failure));
            }
            throw failure;
        }
        if (change == AssignmentChange.UNCHANGED) throw new de.oopexpert.checkit.domain.shared.NotFoundException(ErrorCodes.ASSIGNMENT_NOT_FOUND);
        logs.record(authentication.currentUser().username(), ref.id(), ref.name(), username,
                AssignmentLogEntry.Role.INSPECTOR, AssignmentLogEntry.Action.REVOKE,
                AssignmentLogEntry.Outcome.SUCCESS, null);
    }

    private void record(ClientRef ref, String username, AssignmentLogEntry.Outcome outcome, String reason) {
        record(ref, username, AssignmentLogEntry.Action.ASSIGN, outcome, reason);
    }

    private void record(ClientRef ref, String username, AssignmentLogEntry.Action action,
            AssignmentLogEntry.Outcome outcome, String reason) {
        logs.record(authentication.currentUser().username(), ref.id(), ref.name(), username,
                AssignmentLogEntry.Role.INSPECTOR, action, outcome, reason);
    }

    private static ValidationException validation(String code) {
        return new ValidationException(List.of(new FieldError("username", code)));
    }

    private static FieldConflictException conflict(String code) {
        return new FieldConflictException(code, List.of(new FieldError("username", code)));
    }

    public record InspectorView(String username, ClientRole role, boolean manager) { }

}
