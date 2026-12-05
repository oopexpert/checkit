package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import io.javalin.http.HttpResponseException;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.UndeclaredThrowableException;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Bildet Ausnahmen und Fehlerstatus genau einmal auf die einheitliche Fehlerantwort ab. Entpackt
 * {@link InvocationTargetException}-Ketten (Konvention K5); unbekannte Ausnahmen werden {@code 500 INTERNAL_ERROR}.
 * Ausnahmedetails erreichen weder den Client noch das Log (nur Klassennamen und die {@code requestId}).
 */
@Injectable
public class ExceptionMapper {

    private static final Logger LOG = LoggerFactory.getLogger(ExceptionMapper.class);

    private final JsonSupport json;

    public ExceptionMapper(JsonSupport json) {
        this.json = json;
    }

    /** Handler fuer {@code Exception.class}. */
    public void handle(Exception error, Context ctx) {
        Throwable cause = unwrap(error);
        if (cause instanceof HttpResponseException http) {
            respond(ctx, http.getStatus(), codeForStatus(http.getStatus()));
            return;
        }
        String requestId = newRequestId();
        LOG.error("Unbehandelter Fehler requestId={} typ={}", requestId, cause.getClass().getName());
        write(ctx, ProblemResponse.of(500, "INTERNAL_ERROR", requestId));
    }

    /** Handler fuer Fehlerstatus ohne Ausnahme (z. B. unbekannte Adresse). */
    public void handleStatus(Context ctx, int status) {
        respond(ctx, status, codeForStatus(status));
    }

    static Throwable unwrap(Throwable error) {
        Throwable current = error;
        while (current.getCause() != null
                && (current instanceof InvocationTargetException || current instanceof UndeclaredThrowableException)) {
            current = current.getCause();
        }
        return current;
    }

    static String codeForStatus(int status) {
        return switch (status) {
            case 400 -> "BAD_REQUEST";
            case 404 -> "NOT_FOUND";
            case 405 -> "METHOD_NOT_ALLOWED";
            case 413 -> "PAYLOAD_TOO_LARGE";
            case 415 -> "UNSUPPORTED_MEDIA_TYPE";
            default -> status >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST";
        };
    }

    private void respond(Context ctx, int status, String code) {
        write(ctx, ProblemResponse.of(status, code, newRequestId()));
    }

    private void write(Context ctx, ProblemResponse problem) {
        ctx.status(problem.status());
        ctx.contentType(ProblemResponse.CONTENT_TYPE);
        ctx.result(json.write(problem));
    }

    private static String newRequestId() {
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
