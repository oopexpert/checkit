package de.oopexpert.checkit.application;

import java.text.Collator;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

public final class GermanOrder {
    private GermanOrder() { }

    public static <T> Comparator<T> comparator(java.util.function.Function<T, String> value) {
        Collator german = Collator.getInstance(Locale.GERMAN);
        german.setStrength(Collator.SECONDARY);
        return Comparator.comparing(value, (left, right) -> german.compare(left, right))
                .thenComparing(value, (left, right) -> String.CASE_INSENSITIVE_ORDER.compare(left, right));
    }

    public static List<String> sort(Collection<String> values) {
        return values.stream().sorted(comparator(value -> value)).toList();
    }
}
