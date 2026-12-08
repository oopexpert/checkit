package de.oopexpert.checkit.application;

import de.oopexpert.checkit.domain.ReferenceConflictException;
import java.util.List;

public final class ReferenceConflicts {
    public static final int MAX_REFERENCES = 10;

    private ReferenceConflicts() { }

    public static ReferenceConflictException of(String code, String kind, List<String> names) {
        List<String> sorted = GermanOrder.sort(names);
        int total = names.size();
        List<ReferenceConflictException.Reference> references = sorted.stream().limit(MAX_REFERENCES)
                .map(name -> new ReferenceConflictException.Reference(kind, name)).toList();
        return new ReferenceConflictException(code, references, total);
    }
}
