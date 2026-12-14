package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import io.javalin.http.HttpResponseException;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.shared.AlreadyExistsException;
import de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException;
import de.oopexpert.checkit.domain.identity.AuthenticationFailedException;
import de.oopexpert.checkit.domain.identity.NotAuthenticatedException;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.identity.OwnAccountProtectedException;
import de.oopexpert.checkit.domain.identity.SystemUserProtectedException;
import de.oopexpert.checkit.domain.identity.LastAdministratorException;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.identity.PasswordChangeRequiredException;
import de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.checkit.domain.assignment.UserSelectionUnavailableException;
import de.oopexpert.checkit.domain.reference.ReferenceConflictException;
import de.oopexpert.checkit.domain.release.NothingToReleaseException;
import de.oopexpert.checkit.domain.release.ProfileReleasedException;
import de.oopexpert.checkit.domain.check.CheckIdInUseException;
import de.oopexpert.checkit.domain.release.ProfileNotReleasedException;
import de.oopexpert.checkit.domain.check.NoRequiredRatingsException;
import de.oopexpert.checkit.domain.check.CheckCompletedException;
import de.oopexpert.checkit.domain.check.CheckNotCompletedException;
import de.oopexpert.checkit.domain.check.ItemNotRatedException;
import de.oopexpert.checkit.domain.check.UnitExcludedException;

import de.oopexpert.checkit.domain.release.DraftChangedException;
import de.oopexpert.checkit.domain.release.ReleaseConflictException;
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
    private static final String RESPONSE_WRITTEN_ATTRIBUTE = ExceptionMapper.class.getName() + ".responseWritten";

    private final JsonSupport json;

    public ExceptionMapper(JsonSupport json) {
        this.json = json;
    }

    /** Handler fuer {@code Exception.class}. */
    public void handle(Exception error, Context ctx) {
        Throwable cause = unwrap(error);
        if (cause instanceof HttpProblemException problem) {
            respond(ctx, problem.status(), problem.code());
            return;
        }
        if (cause instanceof io.javalin.http.ContentTooLargeResponse) {
            respond(ctx, 413, "PAYLOAD_TOO_LARGE");
            return;
        }
        if (cause instanceof HttpResponseException http) {
            respond(ctx, http.getStatus(), codeForStatus(http.getStatus()));
            return;
        }
        if (cause instanceof RightsSetupUnavailableException) { respond(ctx, 503, "RIGHTS_SETUP_UNAVAILABLE"); return; }
        if (cause instanceof AssignmentIncompleteException) { respond(ctx, 503, "ASSIGNMENT_INCOMPLETE"); return; }
        if (cause instanceof UserSelectionUnavailableException) { respond(ctx, 503, "USER_SELECTION_UNAVAILABLE"); return; }
        if (hasSqlCause(cause)) { respond(ctx, 503, "SERVICE_UNAVAILABLE"); return; }
        if (cause instanceof AuthenticationFailedException) { respond(ctx, 401, "LOGIN_FAILED"); return; }
        if (cause instanceof NotAuthenticatedException unauthenticated) { respond(ctx, 401, unauthenticated.code()); return; }
        if (cause instanceof PasswordChangeRequiredException) { respond(ctx, 403, "PASSWORD_CHANGE_REQUIRED"); return; }
        if (cause instanceof AccessDeniedException) { respond(ctx, 403, "FORBIDDEN"); return; }
        if (cause instanceof NotFoundException notFound) {
            respond(ctx, 404, notFound.code());
            return;
        }
        if (cause instanceof VersionConflictException) { respond(ctx, 409, "VERSION_CONFLICT"); return; }
        if (cause instanceof NothingToReleaseException) { respond(ctx, 409, "NOTHING_TO_RELEASE"); return; }
        if (cause instanceof DraftChangedException) { respond(ctx, 409, "DRAFT_CHANGED"); return; }
        if (cause instanceof ReleaseConflictException) { respond(ctx, 409, "RELEASE_CONFLICT"); return; }
        if (cause instanceof CheckIdInUseException) { respond(ctx, 409, "CHECK_ID_IN_USE"); return; }
        if (cause instanceof CheckCompletedException) { respond(ctx, 409, "CHECK_COMPLETED"); return; }
        if (cause instanceof ItemNotRatedException) { respond(ctx, 409, "ITEM_NOT_RATED"); return; }
        if (cause instanceof UnitExcludedException) { respond(ctx, 409, "UNIT_EXCLUDED"); return; }
        if (cause instanceof CheckNotCompletedException) { respond(ctx, 409, "CHECK_NOT_COMPLETED"); return; }
        if (cause instanceof ProfileNotReleasedException) { respond(ctx, 409, "PROFILE_NOT_RELEASED"); return; }
        if (cause instanceof NoRequiredRatingsException) { respond(ctx, 422, "NO_REQUIRED_RATINGS"); return; }
        if (cause instanceof ProfileReleasedException) { respond(ctx, 409, "PROFILE_RELEASED"); return; }
        if (cause instanceof ReferenceConflictException conflict) {
            String requestId = newRequestId();
            ctx.status(409);
            ctx.contentType(ProblemResponse.CONTENT_TYPE);
            Object problem = conflict.totals() == null
                    ? new ReferenceProblem(409, conflict.code(), conflict.references(), conflict.total(), requestId)
                    : new MultiReferenceProblem(409, conflict.code(), conflict.references(), conflict.total(), conflict.totals(), requestId);
            ctx.result(json.write(problem));
            ctx.attribute(RESPONSE_WRITTEN_ATTRIBUTE, true);
            return;
        }
        if (cause instanceof AlreadyExistsException alreadyExists) { respond(ctx, 409, alreadyExists.code()); return; }
        if (cause instanceof OwnAccountProtectedException) { respond(ctx, 409, "OWN_ACCOUNT_PROTECTED"); return; }
        if (cause instanceof SystemUserProtectedException) { respond(ctx, 409, "SYSTEM_USER_PROTECTED"); return; }
        if (cause instanceof LastAdministratorException) { respond(ctx, 409, "LAST_ADMINISTRATOR"); return; }
        if (cause instanceof FieldConflictException conflict) {
            writeValidation(ctx, 409, conflict.code(), conflict.fieldErrors());
            return;
        }
        if (cause instanceof ValidationException validation) {
            String requestId = newRequestId();
            int status = validation.code().endsWith("_ALREADY_EXISTS")
                    && !validation.code().equals("ASSIGNMENT_ALREADY_EXISTS") ? 409 : 422;
            writeValidation(ctx, status, validation.code(), validation.fieldErrors());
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

    public void handleUserNotFound(Context ctx) {
        respond(ctx, 404, "USER_NOT_FOUND");
    }

    public void handleClientNotFound(Context ctx) {
        respond(ctx, 404, "CLIENT_NOT_FOUND");
    }

    public void handleCategoryNotFound(Context ctx) { respond(ctx, 404, "CATEGORY_NOT_FOUND"); }

    public void handleCheckNotFound(Context ctx) { respond(ctx, 404, "CHECK_NOT_FOUND"); }

    public void handleCheckElementTypeNotFound(Context ctx) { respond(ctx, 404, "CHECK_ELEMENT_TYPE_NOT_FOUND"); }

    public void handleUnitUnderTestNotFound(Context ctx) { respond(ctx, 404, "UNIT_UNDER_TEST_NOT_FOUND"); }

    public void handleAssignmentNotFound(Context ctx) {
        respond(ctx, 404, "ASSIGNMENT_NOT_FOUND");
    }

    public boolean hasWrittenResponse(Context ctx) {
        return Boolean.TRUE.equals(ctx.attribute(RESPONSE_WRITTEN_ATTRIBUTE));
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
            case 409 -> "CONFLICT";
            case 401 -> "NOT_AUTHENTICATED";
            case 403 -> "FORBIDDEN";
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

    private void writeValidation(Context ctx, int status, String code,
            java.util.List<de.oopexpert.checkit.domain.shared.FieldError> fieldErrors) {
        String requestId = newRequestId();
        if (fieldErrors.isEmpty()) {
            write(ctx, ProblemResponse.of(status, code, requestId));
            return;
        }
        ctx.status(status);
        ctx.contentType(ProblemResponse.CONTENT_TYPE);
        ctx.result(json.write(new ValidationProblem(status, code, fieldErrors, requestId)));
        ctx.attribute(RESPONSE_WRITTEN_ATTRIBUTE, true);
    }

    private void write(Context ctx, ProblemResponse problem) {
        ctx.status(problem.status());
        ctx.contentType(ProblemResponse.CONTENT_TYPE);
        ctx.result(json.write(problem));
        ctx.attribute(RESPONSE_WRITTEN_ATTRIBUTE, true);
    }

    private static String newRequestId() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    private static boolean hasSqlCause(Throwable error) {
        for (Throwable cause = error; cause != null; cause = cause.getCause()) {
            // java.sql ist gemaess ArchitectureTest ausserhalb des Persistence-Adapters verboten.
            if (cause.getClass().getName().equals("java.sql.SQLException")) return true; // NOSONAR java:S1872: preserve layer boundary
        }
        return false;
    }

    private record ValidationProblem(String type, int status, String code,
            java.util.List<de.oopexpert.checkit.domain.shared.FieldError> fieldErrors, String requestId) {
        private ValidationProblem(int status, String code,
                java.util.List<de.oopexpert.checkit.domain.shared.FieldError> fieldErrors, String requestId) {
            this("about:blank", status, code, fieldErrors, requestId);
        }
    }

    private record ReferenceProblem(String type, int status, String code,
            java.util.List<ReferenceConflictException.Reference> references, int total, String requestId) {
        private ReferenceProblem(int status, String code, java.util.List<ReferenceConflictException.Reference> references,
                int total, String requestId) {
            this("about:blank", status, code, references, total, requestId);
        }
    }

    private record MultiReferenceProblem(String type, int status, String code,
            java.util.List<ReferenceConflictException.Reference> references, int total,
            java.util.Map<String, Integer> totals, String requestId) {
        private MultiReferenceProblem(int status, String code, java.util.List<ReferenceConflictException.Reference> references,
                int total, java.util.Map<String, Integer> totals, String requestId) {
            this("about:blank", status, code, references, total, totals, requestId);
        }
    }
}
