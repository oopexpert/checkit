package de.oopexpert.checkit.domain.assignment;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class AssignmentIncompleteException extends RuntimeException {
    public AssignmentIncompleteException() {
        super(ErrorCodes.ASSIGNMENT_INCOMPLETE);
    }
}
