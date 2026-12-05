package de.oopexpert.checkit.adapters.inbound.http;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.json.JavalinJackson;
import io.javalin.json.JsonMapper;

/** Strikte JSON-Verarbeitung (Jackson): unbekannte Felder und Restzeichen werden abgelehnt, Zeitangaben als ISO-8601. */
@Injectable
public class JsonSupport {

    private final ObjectMapper mapper;

    public JsonSupport() {
        this.mapper = new ObjectMapper()
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                .enable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
                .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
    }

    public String write(Object value) {
        try {
            return mapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("JSON-Ausgabe nicht moeglich: " + e.getClass().getSimpleName());
        }
    }

    /** Mapper fuer Javalin (z. B. fuer {@code ctx.bodyAsClass}). */
    public JsonMapper javalinMapper() {
        return new JavalinJackson(mapper, false);
    }
}
