package de.oopexpert.checkit.adapters.inbound.http.schema;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import java.io.IOException;
import java.math.BigDecimal;

/** A JSON default-quantity token, retaining invalid forms for the existing domain validation path. */
@JsonDeserialize(using = DefaultQuantityInput.Deserializer.class)
public record DefaultQuantityInput(Number value) {
    private static final int MAX_TOKEN_LENGTH = 64;

    public static class Deserializer extends JsonDeserializer<DefaultQuantityInput> {
        @Override
        public DefaultQuantityInput deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            JsonToken token = parser.currentToken();
            if (token == JsonToken.VALUE_NUMBER_INT || token == JsonToken.VALUE_NUMBER_FLOAT) {
                String raw = parser.getText();
                if (raw.length() > MAX_TOKEN_LENGTH || raw.indexOf('e') >= 0 || raw.indexOf('E') >= 0) {
                    return invalid();
                }
                try {
                    return new DefaultQuantityInput(new BigDecimal(raw));
                } catch (NumberFormatException invalidNumber) {
                    return invalid();
                }
            }
            if (token == JsonToken.START_OBJECT || token == JsonToken.START_ARRAY) parser.skipChildren();
            return invalid();
        }

        @Override
        public DefaultQuantityInput getNullValue(DeserializationContext context) {
            return new DefaultQuantityInput(null);
        }

        private static DefaultQuantityInput invalid() {
            return new DefaultQuantityInput(Double.NaN);
        }
    }
}
