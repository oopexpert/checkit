package de.oopexpert.checkit.adapters.inbound.http.schema;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.schema.Importance;
import de.oopexpert.checkit.domain.shared.Validation;
import java.math.BigInteger;
import org.junit.jupiter.api.Test;

class CategoryTypeJsonNumberTest {
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void readsOnlyIntegralJsonNumbersAsValidImportance() throws Exception {
        for (int value = 1; value <= 10; value++) {
            JsonNode node = mapper.readTree(Integer.toString(value));
            Validation validation = new Validation();
            assertEquals(value, Importance.from(JsonSupport.numberOrNaN(node), validation).value());
            assertTrue(validation.errors().isEmpty());
        }
        assertInvalid("2.5", "IMPORTANCE_OUT_OF_RANGE");
        assertInvalid("1e1", "IMPORTANCE_OUT_OF_RANGE");
        assertInvalid("\"5\"", "IMPORTANCE_OUT_OF_RANGE");
        assertInvalid("true", "IMPORTANCE_OUT_OF_RANGE");
        assertInvalid("null", "IMPORTANCE_REQUIRED");
        Validation missingValidation = new Validation();
        assertNull(Importance.from(JsonSupport.numberOrNaN(null), missingValidation));
        assertEquals("IMPORTANCE_REQUIRED", missingValidation.errors().getFirst().code());

        Validation hugeValidation = new Validation();
        assertNull(Importance.from(new BigInteger("999999999999999999999999999999999999"), hugeValidation));
        assertEquals("IMPORTANCE_OUT_OF_RANGE", hugeValidation.errors().getFirst().code());
    }

    private void assertInvalid(String json, String expectedCode) throws Exception {
        Validation validation = new Validation();
        Importance.from(JsonSupport.numberOrNaN(mapper.readTree(json)), validation);
        assertEquals(expectedCode, validation.errors().getFirst().code(), json);
        if (expectedCode.equals("IMPORTANCE_OUT_OF_RANGE")) {
            assertEquals(java.util.Map.of("min", 1, "max", 10), validation.errors().getFirst().params());
        }
    }
}
