package de.oopexpert.checkit.domain.check;

import java.math.BigDecimal;
import java.util.Map;

/**
 * Immutable item state used by pure rules and persistence results.
 *
 * <p>{@code notRated} holds the justification of rows that are explicitly "not rated"; {@code comments} holds the optional
 * comment of rows that are not "not rated". A row is never in {@code notRated} and in {@code ratings} or {@code comments}
 * at the same time; a value and a comment may coexist.
 */
public record CheckEntry(BigDecimal quantity, String reason, Map<Long, BigDecimal> ratings, Map<Long, String> notRated,
        Map<Long, String> comments, String unitReason) {
    public CheckEntry {
        ratings = ratings == null ? Map.of() : Map.copyOf(ratings);
        notRated = notRated == null ? Map.of() : Map.copyOf(notRated);
        comments = comments == null ? Map.of() : Map.copyOf(comments);
        for (Long qualityId : notRated.keySet()) {
            if (ratings.containsKey(qualityId) || comments.containsKey(qualityId)) {
                throw new IllegalArgumentException("A not-rated row has neither a value nor a comment: " + qualityId);
            }
        }
    }

    public CheckEntry(BigDecimal quantity, String reason, Map<Long, BigDecimal> ratings) {
        this(quantity, reason, ratings, Map.of(), Map.of(), null);
    }

    public CheckEntry(BigDecimal quantity, String reason, Map<Long, BigDecimal> ratings, Map<Long, String> notRated) {
        this(quantity, reason, ratings, notRated, Map.of(), null);
    }

    public CheckEntry(BigDecimal quantity, String reason, Map<Long, BigDecimal> ratings, Map<Long, String> notRated,
            String unitReason) {
        this(quantity, reason, ratings, notRated, Map.of(), unitReason);
    }

    public boolean isEmpty() {
        return quantity == null && reason == null && ratings.isEmpty() && notRated.isEmpty() && comments.isEmpty()
                && unitReason == null;
    }
}
