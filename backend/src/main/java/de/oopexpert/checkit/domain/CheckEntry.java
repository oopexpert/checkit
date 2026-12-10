package de.oopexpert.checkit.domain;

import java.math.BigDecimal;
import java.util.Map;

/** Immutable item state used by pure rules and persistence results. */
public record CheckEntry(BigDecimal quantity, String reason, Map<Long, BigDecimal> ratings) {
    public CheckEntry {
        ratings = ratings == null ? Map.of() : Map.copyOf(ratings);
    }

    public boolean isEmpty() {
        return quantity == null && reason == null && ratings.isEmpty();
    }
}
