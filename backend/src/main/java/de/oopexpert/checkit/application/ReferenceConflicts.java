package de.oopexpert.checkit.application;

import de.oopexpert.checkit.domain.ReferenceConflictException;
import de.oopexpert.checkit.domain.ReferenceRestrictedException;
import java.util.List;
import java.util.function.Supplier;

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

    public static void deleteOrConflict(Runnable delete, Supplier<List<String>> names, String code, String kind) {
        for (int attempt = 0; attempt < 2; attempt++) {
            try {
                delete.run();
                return;
            } catch (ReferenceRestrictedException blocked) {
                List<String> references = names.get();
                if (!references.isEmpty() || attempt == 1) throw of(code, kind, references);
            }
        }
    }
}
