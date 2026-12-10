package de.oopexpert.checkit.domain;

import java.math.BigDecimal;
import java.util.List;

/** The identifier-free, immutable structure needed to display one check overview. */
public record CheckStructure(List<Unit> units) {
    public CheckStructure { units = List.copyOf(units); }

    public record Unit(String name, String category, List<Item> items) {
        public Unit { items = List.copyOf(items); }
    }

    public record Item(String checkElementType, String unit, BigDecimal defaultQuantity, List<String> qualityElementTypes) {
        public Item { qualityElementTypes = List.copyOf(qualityElementTypes); }
    }
}
