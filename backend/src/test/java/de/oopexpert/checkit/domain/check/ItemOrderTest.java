package de.oopexpert.checkit.domain.check;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class ItemOrderTest {
    private record Item(int level, String name) { }

    private static List<String> sorted(Item... items) {
        List<Item> list = new ArrayList<>(List.of(items));
        list.sort((left, right) -> ItemOrder.compare(left.level(), left.name(), right.level(), right.name()));
        return list.stream().map(Item::name).toList();
    }

    @Test
    void levelAscendingBeatsName() {
        assertEquals(List.of("Fussboden", "Spiegel", "Waschbecken", "Decke"),
                sorted(new Item(9, "Decke"), new Item(3, "Waschbecken"), new Item(1, "Fussboden"), new Item(3, "Spiegel")));
    }

    @Test
    void sameLevelUsesNaturalNameOrderCaseInsensitive() {
        assertEquals(List.of("Fenster 2", "Fenster 10", "wc"), sorted(new Item(5, "wc"), new Item(5, "Fenster 10"), new Item(5, "Fenster 2")));
        assertTrue(ItemOrder.compare(5, "fenster 2", 5, "Fenster 10") < 0);
        assertEquals(0, ItemOrder.compare(5, "Boden", 5, "boden"));
    }

    @Test
    void levelTenIsAfterLevelTwoNotTextual() {
        assertEquals(List.of("B", "A"), sorted(new Item(10, "A"), new Item(2, "B")));
    }
}