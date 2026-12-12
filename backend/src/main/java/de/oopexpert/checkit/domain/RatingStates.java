package de.oopexpert.checkit.domain;

/** Pure state calculation for one required rating. */
public final class RatingStates {
    private RatingStates() { }

    public static String state(CheckEntry entry, long qualityId) {
        if (entry.notRated().containsKey(qualityId)) return "REASONED";
        if (entry.quantity() != null && entry.quantity().signum() == 0) return "QUANTITY_ZERO";
        if (entry.reason() != null) return "REASONED";
        if (entry.ratings().containsKey(qualityId)) return "RATED";
        return "MISSING";
    }

    public static String reasonLevel(CheckEntry entry, long qualityId) {
        if (entry.notRated().containsKey(qualityId)) return "RATING";
        if (entry.quantity() != null && entry.quantity().signum() == 0) return null;
        if (entry.reason() != null) return "ITEM";
        return null;
    }
}
