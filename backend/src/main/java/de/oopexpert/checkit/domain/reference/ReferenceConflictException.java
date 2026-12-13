package de.oopexpert.checkit.domain.reference;

import java.util.List;
import java.util.Map;

public class ReferenceConflictException extends RuntimeException {
    private final String code;
    private final List<Reference> references;
    private final int total;
    private final Map<String, Integer> totals;

    public ReferenceConflictException(String code, List<Reference> references, int total) {
        this(code, references, total, null);
    }

    public ReferenceConflictException(String code, List<Reference> references, int total, Map<String, Integer> totals) {
        super(code);
        this.code = code;
        this.references = List.copyOf(references);
        this.total = total;
        this.totals = totals == null ? null : java.util.Collections.unmodifiableMap(new java.util.LinkedHashMap<>(totals));
    }

    public String code() { return code; }
    public List<Reference> references() { return references; }
    public int total() { return total; }
    public Map<String, Integer> totals() { return totals; }

    public record Reference(String kind, String name) { }
}
