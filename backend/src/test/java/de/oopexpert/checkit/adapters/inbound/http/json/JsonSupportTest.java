package de.oopexpert.checkit.adapters.inbound.http.json;

import de.oopexpert.checkit.adapters.inbound.http.schema.CheckElementController;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import de.oopexpert.checkit.domain.schema.DefaultQuantity;
import de.oopexpert.checkit.domain.shared.Validation;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class JsonSupportTest {
    private final JsonSupport json = new JsonSupport();

    @Test
    void serializesBigDecimalAsPlainJsonNumber() {
        assertEquals("10", json.write(new BigDecimal("1E+1")));
        assertEquals("0.0000001", json.write(new BigDecimal("1E-7")));
    }

    @Test
    void readsNullAndMissingDefaultQuantityAndRetainsInvalidValuesForDomainValidation() {
        CheckElementController.CreateRequest nullValue = read("{\"checkElementType\":\"A\",\"defaultQuantity\":null}");
        assertNull(nullValue.defaultQuantity().value());
        CheckElementController.CreateRequest omitted = read("{\"checkElementType\":\"A\"}");
        assertNull(omitted.defaultQuantity());

        for (String invalid : new String[] {"\"5\"", "true", "{}", "[]", "1e1", "1E+99999999999",
                "1e-99999999999", "1E+400", "0.0000001", "9".repeat(2_000), "-0"}) {
            CheckElementController.CreateRequest request = read("{\"checkElementType\":\"A\",\"defaultQuantity\":" + invalid + "}");
            Validation validation = new Validation();
            assertNull(DefaultQuantity.from(request.defaultQuantity().value(), validation), invalid);
            assertEquals("DEFAULT_QUANTITY_OUT_OF_RANGE", validation.errors().getFirst().code(), invalid);
        }
    }

    private CheckElementController.CreateRequest read(String body) {
        return json.read(context(body), CheckElementController.CreateRequest.class);
    }

    private static io.javalin.http.Context context(String body) {
        return (io.javalin.http.Context) java.lang.reflect.Proxy.newProxyInstance(
                io.javalin.http.Context.class.getClassLoader(), new Class<?>[] {io.javalin.http.Context.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "header" -> "application/json";
                    case "bodyInputStream" -> new java.io.ByteArrayInputStream(body.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    default -> null;
                });
    }
}
