package de.oopexpert.checkit.application;

import de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException;
import de.oopexpert.checkit.domain.assignment.UserSelectionUnavailableException;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

final class AssignmentFailureReason {
    private AssignmentFailureReason() { }

    static String of(RuntimeException failure) {
        if (failure instanceof AssignmentIncompleteException) return ErrorCodes.ASSIGNMENT_INCOMPLETE;
        if (failure instanceof RightsSetupUnavailableException) return ErrorCodes.RIGHTS_SETUP_UNAVAILABLE;
        if (failure instanceof UserSelectionUnavailableException) return ErrorCodes.USER_SELECTION_UNAVAILABLE;
        if (failure instanceof NotFoundException notFound && ErrorCodes.CLIENT_NOT_FOUND.equals(notFound.code())) {
            return ErrorCodes.CLIENT_NOT_FOUND;
        }
        return hasSqlCause(failure) ? ErrorCodes.SERVICE_UNAVAILABLE : ErrorCodes.INTERNAL_ERROR;
    }

    private static boolean hasSqlCause(Throwable failure) {
        Throwable cause = failure.getCause();
        // java.sql is forbidden in application (ArchitectureTest); use the class name without an infrastructure dependency.
        return cause != null && cause != failure
                && (cause.getClass().getName().equals("java.sql.SQLException") // NOSONAR java:S1872: avoid forbidden java.sql dependency in application
                        || hasSqlCause(cause));
    }
}
