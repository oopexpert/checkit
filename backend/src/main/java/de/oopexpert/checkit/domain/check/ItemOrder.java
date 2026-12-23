package de.oopexpert.checkit.domain.check;

/** Order of check items (categorized check element types) within a unit: level ascending, then natural name. */
public final class ItemOrder {
    private ItemOrder() { }

    public static int compare(int leftLevel, String leftName, int rightLevel, String rightName) {
        int levelOrder = Integer.compare(leftLevel, rightLevel);
        return levelOrder != 0 ? levelOrder : NaturalNameOrder.compare(leftName, rightName);
    }
}