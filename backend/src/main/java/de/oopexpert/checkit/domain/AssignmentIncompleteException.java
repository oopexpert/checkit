package de.oopexpert.checkit.domain;

public class AssignmentIncompleteException extends RuntimeException {
    public AssignmentIncompleteException() {
        super("ASSIGNMENT_INCOMPLETE");
    }
}
