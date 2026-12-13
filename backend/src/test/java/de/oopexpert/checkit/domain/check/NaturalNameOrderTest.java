package de.oopexpert.checkit.domain.check;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.Test;

class NaturalNameOrderTest {
    @Test
    void sortsNumbersNaturallyAndIgnoresCase() {
        assertEquals(List.of("Flur EG", "küche", "WC 2", "WC 10"),
                List.of("WC 10", "WC 2", "küche", "Flur EG").stream().sorted(NaturalNameOrder.comparator()).toList());
    }
}
