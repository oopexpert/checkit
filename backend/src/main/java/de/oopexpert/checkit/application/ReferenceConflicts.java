package de.oopexpert.checkit.application;

import de.oopexpert.checkit.domain.reference.ReferenceConflictException;
import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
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

    public static ReferenceConflictException ofKinds(String code, Map<String, List<String>> namesByKind) {
        Map<String, List<String>> activeKinds = new LinkedHashMap<>();
        namesByKind.forEach((kind, names) -> {
            if (!names.isEmpty()) activeKinds.put(kind, names);
        });
        if (activeKinds.size() == 1) {
            var only = activeKinds.entrySet().iterator().next();
            return of(code, only.getKey(), only.getValue());
        }
        if (activeKinds.isEmpty()) return new ReferenceConflictException(code, List.of(), 0);
        Map<String, Integer> totals = new LinkedHashMap<>();
        List<ReferenceConflictException.Reference> references = new java.util.ArrayList<>();
        int total = 0;
        for (var entry : activeKinds.entrySet()) {
            List<String> sorted = GermanOrder.sort(entry.getValue());
            totals.put(entry.getKey(), sorted.size());
            total += sorted.size();
            sorted.stream().limit(MAX_REFERENCES)
                    .map(name -> new ReferenceConflictException.Reference(entry.getKey(), name))
                    .forEach(references::add);
        }
        return new ReferenceConflictException(code, references, total, totals);
    }

    public static void deleteOrConflictByKind(Runnable delete, Supplier<Map<String, List<String>>> namesByKind,
            String code) {
        for (int attempt = 0; attempt < 2; attempt++) {
            try {
                delete.run();
                return;
            } catch (ReferenceRestrictedException blocked) {
                Map<String, List<String>> references = namesByKind.get();
                if (references.values().stream().anyMatch(names -> !names.isEmpty()) || attempt == 1) {
                    throw ofKinds(code, references);
                }
            }
        }
    }
}
