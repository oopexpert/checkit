package de.oopexpert.checkit.domain.check;

/** Pure normalization and state transition for a complete excluded unit. */
public final class UnitExclusionRules {
    private UnitExclusionRules() { }

    public static String normalizeReason(String reason) {
        return CheckItemRules.normalizeRatingReason(reason);
    }

    public static CheckEntry setReason(CheckEntry current, String reason) {
        String normalized = normalizeReason(reason);
        if (normalized == null) {
            return new CheckEntry(current.quantity(), current.reason(), current.ratings(), current.notRated(),
                    current.comments(), null);
        }
        return new CheckEntry(null, null, java.util.Map.of(), java.util.Map.of(), java.util.Map.of(), normalized);
    }
}
