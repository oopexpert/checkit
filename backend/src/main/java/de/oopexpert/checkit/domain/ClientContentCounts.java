package de.oopexpert.checkit.domain;

public record ClientContentCounts(int categories, int checkElementTypes, int unitsUnderTest) {
    public ClientContentCounts {
        if (categories < 0 || checkElementTypes < 0 || unitsUnderTest < 0) {
            throw new IllegalArgumentException("Content counts cannot be negative");
        }
    }

    public boolean isEmpty() {
        return categories == 0 && checkElementTypes == 0 && unitsUnderTest == 0;
    }
}
