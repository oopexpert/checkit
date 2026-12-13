package de.oopexpert.checkit.domain.assignment;

public class AssignmentIncompleteException extends RuntimeException {
    public AssignmentIncompleteException() {
        super("ASSIGNMENT_INCOMPLETE");
    }
}
