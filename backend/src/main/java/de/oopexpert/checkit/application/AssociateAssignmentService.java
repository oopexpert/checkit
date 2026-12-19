package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientAssignmentPort;
import de.oopexpert.checkit.domain.assignment.AssignmentChange;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.identity.Username;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Set;

@Injectable
public class AssociateAssignmentService {
    private final ClientAssignmentPort assignments;
    private final ClientAccessPort access;
    private final AuthenticationPort authentication;
    private final AssignmentLogService logs;

    public AssociateAssignmentService(ClientAssignmentPort assignments, ClientAccessPort access,
            AuthenticationPort authentication, AssignmentLogService logs) {
        this.assignments = assignments;
        this.access = access;
        this.authentication = authentication;
        this.logs = logs;
    }

    public List<String> list(ClientRef ref) {
        return GermanOrder.sort(assignments.associates(ref.id()));
    }

    public List<String> candidates(ClientRef ref) {
        Set<String> managers = Set.copyOf(assignments.managers(ref.id()));
        Set<String> associates = Set.copyOf(assignments.associates(ref.id()));
        Set<String> administrators = assignments.administrators();
        return GermanOrder.sort(assignments.listUsernames().stream()
                .filter(username -> !managers.contains(username))
                .filter(username -> !associates.contains(username))
                .filter(username -> !administrators.contains(username))
                .toList());
    }

    public void assign(ClientRef ref, String rawUsername) {
        String username = Username.normalize(rawUsername);
        if (username.isEmpty()) throw validation("USERNAME_REQUIRED");

        AssignmentChange change;
        String deniedReason = null;
        try {
            access.ensureAuthorities();
            access.ensureRegistered(ref.id());
            if (!assignments.userExists(username)) throw validation("USERNAME_UNKNOWN");
            if (assignments.administrators().contains(username)) {
                deniedReason = "ADMINISTRATOR_CANNOT_ASSOCIATE";
                change = null;
            } else if (assignments.managers(ref.id()).contains(username)) {
                deniedReason = "ASSOCIATE_VIA_MANAGER";
                change = null;
            } else if (!assignments.listUsernames().contains(username)) {
                throw validation("USERNAME_UNKNOWN");
            } else {
                change = assignments.assignAssociate(ref.id(), username);
            }
        } catch (FieldConflictException conflict) {
            if (conflict.code().equals("ASSOCIATE_VIA_MANAGER")) {
                record(ref, username, AssignmentLogEntry.Outcome.DENIED, conflict.code());
            } else {
                record(ref, username, AssignmentLogEntry.Outcome.FAILED, AssignmentFailureReason.of(conflict));
            }
            throw conflict;
        } catch (ValidationException expected) {
            throw expected;
        } catch (NotFoundException missing) {
            if (missing.code().equals("USER_NOT_FOUND")) throw validation("USERNAME_UNKNOWN");
            record(ref, username, AssignmentLogEntry.Outcome.FAILED, AssignmentFailureReason.of(missing));
            throw missing;
        } catch (AccessDeniedException denied) {
            record(ref, username, AssignmentLogEntry.Outcome.DENIED, "FORBIDDEN");
            throw denied;
        } catch (RuntimeException failure) {
            record(ref, username, AssignmentLogEntry.Outcome.FAILED, AssignmentFailureReason.of(failure));
            throw failure;
        }

        if (deniedReason != null) {
            record(ref, username, AssignmentLogEntry.Outcome.DENIED, deniedReason);
            throw conflict(deniedReason);
        }
        if (change == AssignmentChange.UNCHANGED) throw conflict("ASSIGNMENT_ALREADY_EXISTS");
        record(ref, username, AssignmentLogEntry.Outcome.SUCCESS, null);
    }

    private void record(ClientRef ref, String username, AssignmentLogEntry.Outcome outcome, String reason) {
        logs.record(authentication.currentUser().username(), ref.id(), ref.name(), username,
                AssignmentLogEntry.Role.ASSOCIATE, AssignmentLogEntry.Action.ASSIGN, outcome, reason);
    }

    private static ValidationException validation(String code) {
        return new ValidationException(List.of(new FieldError("username", code)));
    }

    private static FieldConflictException conflict(String code) {
        return new FieldConflictException(code, List.of(new FieldError("username", code)));
    }
}
