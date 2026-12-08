package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class JsonSupportTest {
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void convertsOnlyJsonNumbersAndNullToNumbersAndOtherValuesToNaN() throws Exception {
        assertNull(JsonSupport.numberOrNaN(null));
        assertNull(JsonSupport.numberOrNaN(mapper.readTree("null")));
        assertEquals(2.5, JsonSupport.numberOrNaN(mapper.readTree("2.5")).doubleValue());
        assertEquals(10, JsonSupport.numberOrNaN(mapper.readTree("1e1")).intValue());
        for (String invalid : java.util.List.of("\"5\"", "true", "{}", "[]")) {
            Number value = JsonSupport.numberOrNaN(mapper.readTree(invalid));
            assertInstanceOf(Double.class, value);
            assertTrue(Double.isNaN(value.doubleValue()), invalid);
        }
    }
}
