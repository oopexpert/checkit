package de.oopexpert.checkit.application;

import de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException;
import de.oopexpert.checkit.domain.assignment.UserSelectionUnavailableException;

final class AssignmentFailureReason {
    private AssignmentFailureReason() { }

    static String of(RuntimeException failure) {
        if (failure instanceof AssignmentIncompleteException) return "ASSIGNMENT_INCOMPLETE";
        if (failure instanceof RightsSetupUnavailableException) return "RIGHTS_SETUP_UNAVAILABLE";
        if (failure instanceof UserSelectionUnavailableException) return "USER_SELECTION_UNAVAILABLE";
        if (failure instanceof NotFoundException notFound && "CLIENT_NOT_FOUND".equals(notFound.code())) {
            return "CLIENT_NOT_FOUND";
        }
        return hasSqlCause(failure) ? "SERVICE_UNAVAILABLE" : "INTERNAL_ERROR";
    }

    private static boolean hasSqlCause(Throwable failure) {
        Throwable cause = failure.getCause();
        return cause != null && cause != failure
                && (cause.getClass().getName().equals("java.sql.SQLException") || hasSqlCause(cause));
    }
}
