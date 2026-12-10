package de.oopexpert.checkit.domain;

public record ClientContentCounts(int categories, int checkElementTypes, int unitsUnderTest, int profiles,
        int releasedProfiles) {
    public ClientContentCounts(int categories, int checkElementTypes, int unitsUnderTest) {
        this(categories, checkElementTypes, unitsUnderTest, 0, 0);
    }

    public ClientContentCounts(int categories, int checkElementTypes, int unitsUnderTest, int profiles) {
        this(categories, checkElementTypes, unitsUnderTest, profiles, 0);
    }

    public ClientContentCounts {
        if (categories < 0 || checkElementTypes < 0 || unitsUnderTest < 0 || profiles < 0 || releasedProfiles < 0) {
            throw new IllegalArgumentException("Content counts cannot be negative");
        }
    }
}
