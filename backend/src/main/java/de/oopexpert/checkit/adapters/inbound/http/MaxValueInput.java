package de.oopexpert.checkit.adapters.inbound.http;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import java.io.IOException;
import java.math.BigDecimal;

/** A JSON max-value token, retaining invalid forms for the existing domain validation path. */
@JsonDeserialize(using = MaxValueInput.Deserializer.class)
public record MaxValueInput(Number value) {
    private static final int MAX_TOKEN_LENGTH = 64;

    public static class Deserializer extends JsonDeserializer<MaxValueInput> {
        @Override
        public MaxValueInput deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            JsonToken token = parser.currentToken();
            if (token == JsonToken.VALUE_NUMBER_INT || token == JsonToken.VALUE_NUMBER_FLOAT) {
                String raw = parser.getText();
                if (raw.length() > MAX_TOKEN_LENGTH || raw.indexOf('e') >= 0 || raw.indexOf('E') >= 0) {
                    return invalid();
                }
                try {
                    return new MaxValueInput(new BigDecimal(raw));
                } catch (NumberFormatException invalidNumber) {
                    return invalid();
                }
            }
            if (token == JsonToken.START_OBJECT || token == JsonToken.START_ARRAY) parser.skipChildren();
            return invalid();
        }

        @Override
        public MaxValueInput getNullValue(DeserializationContext context) {
            return new MaxValueInput(null);
        }

        private static MaxValueInput invalid() {
            return new MaxValueInput(Double.NaN);
        }
    }
}
