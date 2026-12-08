package de.oopexpert.checkit.domain;

import java.util.List;

public class ReferenceConflictException extends RuntimeException {
    private final String code;
    private final List<Reference> references;
    private final int total;

    public ReferenceConflictException(String code, List<Reference> references, int total) {
        super(code);
        this.code = code;
        this.references = List.copyOf(references);
        this.total = total;
    }

    public String code() { return code; }
    public List<Reference> references() { return references; }
    public int total() { return total; }

    public record Reference(String kind, String name) { }
}
