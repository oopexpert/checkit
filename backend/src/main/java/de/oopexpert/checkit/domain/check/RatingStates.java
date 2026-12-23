package de.oopexpert.checkit.domain.check;

/** Pure state calculation for one required rating. */
public final class RatingStates {
    private RatingStates() { }

    public static String state(CheckEntry entry, long qualityId) {
        if (entry.unitReason() != null) return "REASONED";
        if (entry.reason() != null) return "REASONED";
        if (entry.notRated().containsKey(qualityId)) return "REASONED";
        if (entry.ratings().containsKey(qualityId)) return "RATED";
        return "MISSING";
    }

    public static String reasonLevel(CheckEntry entry, long qualityId) {
        if (entry.unitReason() != null) return "UNIT";
        if (entry.reason() != null) return "ITEM";
        if (entry.notRated().containsKey(qualityId)) return "RATING";
        return null;
    }

    public static String reason(CheckEntry entry, long qualityId) {
        if (entry.unitReason() != null) return entry.unitReason();
        if (entry.reason() != null) return entry.reason();
        return entry.notRated().get(qualityId);
    }

    /** Own text of the row (comment or justification of "not rated"); null if none. Independent of higher levels. */
    public static String comment(CheckEntry entry, long qualityId) {
        String justification = entry.notRated().get(qualityId);
        return justification != null ? justification : entry.comments().get(qualityId);
    }
}
