package de.oopexpert.checkit.adapters.inbound.http.json;

import de.oopexpert.checkit.adapters.inbound.http.problem.HttpProblemException;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import com.fasterxml.jackson.core.JsonFactory;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.json.JsonReadFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import io.javalin.json.JavalinJackson;
import io.javalin.json.JsonMapper;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;

/** Strikte JSON-Verarbeitung (Jackson): unbekannte Felder und Restzeichen werden abgelehnt, Zeitangaben als ISO-8601. */
@Injectable
public class JsonSupport {

    public static final long MAX_REQUEST_SIZE_BYTES = 32 * 1024;
    /** Content-Type der JSON-Antworten. */
    public static final String CONTENT_TYPE = "application/json; charset=utf-8";
    private final ObjectMapper mapper;
    private final ObjectMapper defaultQuantityRequestMapper;

    public JsonSupport() {
        this.mapper = configuredMapper(new ObjectMapper());
        this.defaultQuantityRequestMapper = configuredMapper(new ObjectMapper(JsonFactory.builder()
                .streamReadConstraints(com.fasterxml.jackson.core.StreamReadConstraints.builder()
                        .maxNumberLength((int) MAX_REQUEST_SIZE_BYTES).build())
                .enable(JsonReadFeature.ALLOW_NON_NUMERIC_NUMBERS)
                .build()));
    }

    private static ObjectMapper configuredMapper(ObjectMapper objectMapper) {
        return objectMapper
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                .enable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
                .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)
                .enable(SerializationFeature.WRITE_BIGDECIMAL_AS_PLAIN);
    }

    public String write(Object value) {
        try {
            return mapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("JSON-Ausgabe nicht moeglich: " + e.getClass().getSimpleName());
        }
    }

    public static Number numberOrNaN(JsonNode node) {
        if (node == null || node.isNull()) return null;
        return node.isNumber() ? node.numberValue() : Double.NaN;
    }

    /** Liest JSON-Anfragekoerper zentral und lehnt ungueltige oder zu grosse Koerper ohne Parserdetails ab. */
    public <T> T read(Context context, Class<T> type) {
        requireJsonContentType(context);
        byte[] bodyBytes = readBody(context);
        String body;
        try {
            body = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bodyBytes)).toString();
        } catch (CharacterCodingException invalidUtf8) {
            throw payloadProblem();
        }
        try {
            ObjectMapper requestMapper = BoundedJsonRequest.class.isAssignableFrom(type) ? defaultQuantityRequestMapper : mapper;
            T value = requestMapper.readValue(body, type);
            if (value == null) throw payloadProblem();
            return value;
        } catch (JsonProcessingException invalidJson) {
            throw payloadProblem();
        }
    }

    private static byte[] readBody(Context context) {
        try (InputStream input = context.bodyInputStream(); ByteArrayOutputStream body = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            long total = 0;
            int count;
            while ((count = input.read(buffer)) != -1) {
                total += count;
                if (total > MAX_REQUEST_SIZE_BYTES) {
                    throw new HttpProblemException(413, ErrorCodes.PAYLOAD_TOO_LARGE);
                }
                body.write(buffer, 0, count);
            }
            return body.toByteArray();
        } catch (IOException readFailure) {
            throw payloadProblem();
        }
    }

    private static void requireJsonContentType(Context context) {
        String contentType = context.header("Content-Type");
        if (contentType == null) unsupportedMediaType();
        String[] parts = contentType.split(";", -1);
        if (!parts[0].trim().equalsIgnoreCase("application/json")) {
            unsupportedMediaType();
        }

        boolean charsetSeen = false;
        boolean unsupportedParameter = false;
        // Only one UTF-8 charset parameter is accepted; absent charset defaults to UTF-8 as required for JSON.
        for (int index = 1; index < parts.length; index++) {
            String[] parameter = parts[index].trim().split("=", 2);
            if (parameter.length != 2 || !parameter[0].trim().equalsIgnoreCase("charset") || charsetSeen) {
                unsupportedParameter = true;
            } else {
                charsetSeen = true;
                requireUtf8(parameter[1].trim());
            }
        }
        if (unsupportedParameter) unsupportedMediaType();
    }

    private static void requireUtf8(String charsetName) {
        try {
            boolean quoted = charsetName.startsWith("\"") && charsetName.endsWith("\"");
            if (charsetName.isBlank() || charsetName.startsWith("\"") != charsetName.endsWith("\"")
                    || quoted && charsetName.length() < 3) {
                unsupportedMediaType();
            }
            String value = quoted ? charsetName.substring(1, charsetName.length() - 1) : charsetName;
            if (!Charset.forName(value).equals(StandardCharsets.UTF_8)) {
                unsupportedMediaType();
            }
        } catch (IllegalArgumentException invalidCharset) {
            unsupportedMediaType();
        }
    }

    // Unknown, duplicate, malformed and non-UTF-8 parameters are rejected instead of silently reinterpreted.

    private static void unsupportedMediaType() {
        throw new HttpProblemException(415, ErrorCodes.UNSUPPORTED_MEDIA_TYPE);
    }

    private static HttpProblemException payloadProblem() {
        return new HttpProblemException(422, ErrorCodes.VALIDATION_FAILED);
    }

    /** Mapper fuer Javalins JSON-Ausgaben; eingehende API-Koerper liest ausschliesslich {@link #read(Context, Class)}. */
    public JsonMapper javalinMapper() {
        return new JavalinJackson(mapper, false);
    }

}
