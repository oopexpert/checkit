package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import de.oopexpert.checkit.domain.AccessDeniedException;
import de.oopexpert.checkit.domain.ClientAlreadyExistsException;
import de.oopexpert.checkit.domain.CategoryAlreadyExistsException;
import de.oopexpert.checkit.domain.UnitUnderTestAlreadyExistsException;
import de.oopexpert.checkit.domain.FieldConflictException;
import de.oopexpert.checkit.domain.RightsSetupUnavailableException;
import de.oopexpert.checkit.domain.ReferenceConflictException;
import io.javalin.http.Context;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class ExceptionMapperTest {

    @Test
    void unwrapsNestedInvocationTargetExceptions() {
        IllegalStateException cause = new IllegalStateException("echt");
        Exception wrapped = new InvocationTargetException(new InvocationTargetException(cause));

        assertSame(cause, ExceptionMapper.unwrap(wrapped));
    }

    @Test
    void keepsOrdinaryExceptionsAndTheirCauses() {
        RuntimeException outer = new RuntimeException("aussen", new IllegalStateException("innen"));

        assertSame(outer, ExceptionMapper.unwrap(outer));
    }

    @Test
    void mapsStatusToStableCodes() {
        assertEquals("BAD_REQUEST", ExceptionMapper.codeForStatus(400));
        assertEquals("NOT_FOUND", ExceptionMapper.codeForStatus(404));
        assertEquals("PAYLOAD_TOO_LARGE", ExceptionMapper.codeForStatus(413));
        assertEquals("UNSUPPORTED_MEDIA_TYPE", ExceptionMapper.codeForStatus(415));
        assertEquals("INTERNAL_ERROR", ExceptionMapper.codeForStatus(500));
    }

    @Test
    void accessDeniedReturnsForbiddenWithoutExceptionDetails() {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class},
                (proxy, method, args) -> {
                    if (method.getName().equals("status") && args[0] instanceof Integer value) status.set(value);
                    if (method.getName().equals("result") && args[0] instanceof String value) body.set(value);
                    return proxy;
                });
        new ExceptionMapper(new JsonSupport()).handle(new AccessDeniedException(), context);

        assertEquals(403, status.get());
        assertTrue(body.get().contains("\"code\":\"FORBIDDEN\""));
        assertFalse(body.get().contains(AccessDeniedException.class.getName()));
    }

    @Test
    void mapsJavalinPayloadTooLargeResponseToStableProblem() {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class},
                (proxy, method, args) -> {
                    if (method.getName().equals("status") && args[0] instanceof Integer value) status.set(value);
                    if (method.getName().equals("result") && args[0] instanceof String value) body.set(value);
                    return proxy;
                });

        new ExceptionMapper(new JsonSupport()).handle(new io.javalin.http.ContentTooLargeResponse("private detail"), context);

        assertEquals(413, status.get());
        assertTrue(body.get().contains("\"code\":\"PAYLOAD_TOO_LARGE\""));
        assertFalse(body.get().contains("private detail"));
    }

    @Test
    void mapsCentralJsonReaderPayloadLimitToStableProblem() {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class},
                (proxy, method, args) -> {
                    if (method.getName().equals("status") && args[0] instanceof Integer value) status.set(value);
                    if (method.getName().equals("result") && args[0] instanceof String value) body.set(value);
                    return proxy;
                });

        new ExceptionMapper(new JsonSupport()).handle(new HttpProblemException(413, "PAYLOAD_TOO_LARGE"), context);

        assertEquals(413, status.get());
        assertTrue(body.get().contains("\"code\":\"PAYLOAD_TOO_LARGE\""));
        assertFalse(body.get().contains("PAYLOAD_TOO_LARGE\"\""));
    }

    @Test
    void mapsRightsSetupFailureWithoutExposingTechnicalDetails() {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class},
                (proxy, method, args) -> {
                    if (method.getName().equals("status") && args[0] instanceof Integer value) status.set(value);
                    if (method.getName().equals("result") && args[0] instanceof String value) body.set(value);
                    return proxy;
                });

        new ExceptionMapper(new JsonSupport()).handle(
                new RightsSetupUnavailableException(new IllegalStateException("private SQL detail")), context);

        assertEquals(503, status.get());
        assertTrue(body.get().contains("\"code\":\"RIGHTS_SETUP_UNAVAILABLE\""));
        assertFalse(body.get().contains("private SQL detail"));
    }

    @Test
    void mapsClientAlreadyExistsToConflictWithNameFieldError() {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class},
                (proxy, method, args) -> {
                    if (method.getName().equals("status") && args[0] instanceof Integer value) status.set(value);
                    if (method.getName().equals("result") && args[0] instanceof String value) body.set(value);
                    return proxy;
                });
        new ExceptionMapper(new JsonSupport()).handle(new ClientAlreadyExistsException(), context);
        assertEquals(409, status.get());
        assertTrue(body.get().contains("\"code\":\"CLIENT_ALREADY_EXISTS\""));
        assertTrue(body.get().contains("\"code\":\"NAME_TAKEN\""));
    }

    @Test
    void referenceConflictCarriesReferencesAndTotalWithoutIdsAndOtherErrorsDoNot() throws Exception {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        new ExceptionMapper(new JsonSupport()).handle(new ReferenceConflictException("CATEGORY_TYPE_IN_USE",
                java.util.List.of(new ReferenceConflictException.Reference("UNIT_UNDER_TEST", "WC")), 12), context(status, body));
        assertEquals(409, status.get());
        JsonNode response = new com.fasterxml.jackson.databind.ObjectMapper().readTree(body.get());
        assertEquals("about:blank", response.path("type").asText());
        assertEquals("CATEGORY_TYPE_IN_USE", response.path("code").asText());
        assertEquals(12, response.path("total").asInt());
        assertEquals(java.util.Set.of("kind", "name"), fieldNames(response.path("references").get(0)));
        assertFalse(response.has("totals"));
        assertFalse(body.get().contains("\"id\""));
        body.set(null);
        new ExceptionMapper(new JsonSupport()).handle(new ReferenceConflictException("CATEGORY_IN_USE",
                java.util.List.of(new ReferenceConflictException.Reference("UNIT_UNDER_TEST", "WC"),
                        new ReferenceConflictException.Reference("PROFILE", "Standard")), 2,
                java.util.Map.of("UNIT_UNDER_TEST", 1, "PROFILE", 1)), context(status, body));
        JsonNode multi = new com.fasterxml.jackson.databind.ObjectMapper().readTree(body.get());
        assertEquals(java.util.Set.of("type", "status", "code", "references", "total", "totals", "requestId"), fieldNames(multi));
        assertEquals(1, multi.path("totals").path("UNIT_UNDER_TEST").asInt());
        assertEquals(1, multi.path("totals").path("PROFILE").asInt());
        body.set(null);
        new ExceptionMapper(new JsonSupport()).handle(new AccessDeniedException(), context(status, body));
        assertFalse(new com.fasterxml.jackson.databind.ObjectMapper().readTree(body.get()).has("references"));
    }

    @Test
    void clientNotEmptyHasItsOwnCountOnlyProblemShapeWithoutChangingExistingProblems() throws Exception {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        Context context = context(status, body);

        new ExceptionMapper(new JsonSupport()).handle(new de.oopexpert.checkit.domain.ClientNotEmptyException(
                new de.oopexpert.checkit.domain.ClientContentCounts(2, 1, 5, 1)), context);

        assertEquals(409, status.get());
        JsonNode response = new com.fasterxml.jackson.databind.ObjectMapper().readTree(body.get());
        assertEquals(java.util.Set.of("type", "status", "code", "counts", "requestId"), fieldNames(response));
        assertEquals("about:blank", response.path("type").asText());
        assertEquals(409, response.path("status").asInt());
        assertEquals("CLIENT_NOT_EMPTY", response.path("code").asText());
        assertEquals(java.util.Set.of("categories", "checkElementTypes", "unitsUnderTest", "profiles"), fieldNames(response.path("counts")));
        assertEquals(2, response.path("counts").path("categories").asInt());
        assertEquals(1, response.path("counts").path("checkElementTypes").asInt());
        assertEquals(5, response.path("counts").path("unitsUnderTest").asInt());
        assertEquals(1, response.path("counts").path("profiles").asInt());
        assertTrue(response.path("requestId").asText().matches("[0-9a-f]{8}"));
        assertFalse(response.has("references"));
        assertFalse(response.has("total"));

        body.set(null);
        new ExceptionMapper(new JsonSupport()).handle(new AccessDeniedException(), context);
        JsonNode existingProblem = new com.fasterxml.jackson.databind.ObjectMapper().readTree(body.get());
        assertEquals(java.util.Set.of("type", "status", "code", "requestId"), fieldNames(existingProblem));
        assertEquals("FORBIDDEN", existingProblem.path("code").asText());
    }

    @Test
    void mapsCategoryAlreadyExistsToConflictWithNameTakenFieldError() {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        new ExceptionMapper(new JsonSupport()).handle(new CategoryAlreadyExistsException(), context(status, body));
        assertEquals(409, status.get());
        assertTrue(body.get().contains("\"code\":\"CATEGORY_ALREADY_EXISTS\""));
        assertTrue(body.get().contains("\"field\":\"name\""));
        assertTrue(body.get().contains("\"code\":\"NAME_TAKEN\""));
    }

    @Test void mapsUnitUnderTestDuplicateToConflictWithNameTakenFieldError() {
        AtomicInteger status = new AtomicInteger(); AtomicReference<String> body = new AtomicReference<>();
        new ExceptionMapper(new JsonSupport()).handle(new UnitUnderTestAlreadyExistsException(), context(status, body));
        assertEquals(409, status.get()); assertTrue(body.get().contains("\"code\":\"UNIT_UNDER_TEST_ALREADY_EXISTS\""));
        assertTrue(body.get().contains("\"field\":\"name\"") && body.get().contains("\"code\":\"NAME_TAKEN\""));
    }

    @Test
    void mapsFieldConflictToConflictWithFieldCodeAsTopLevelCode() {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        Context context = context(status, body);

        new ExceptionMapper(new JsonSupport()).handle(new FieldConflictException("INSPECTOR_VIA_MANAGER",
                java.util.List.of(new de.oopexpert.checkit.domain.FieldError("username", "INSPECTOR_VIA_MANAGER"))), context);

        assertEquals(409, status.get());
        assertTrue(body.get().contains("\"code\":\"INSPECTOR_VIA_MANAGER\""));
        assertTrue(body.get().contains("\"field\":\"username\""));
    }

    @Test
    void mapsAssignmentSelectionFailuresToServiceUnavailable() {
        assertProblem(new de.oopexpert.checkit.domain.AssignmentIncompleteException(), 503, "ASSIGNMENT_INCOMPLETE");
        assertProblem(new de.oopexpert.checkit.domain.UserSelectionUnavailableException(), 503, "USER_SELECTION_UNAVAILABLE");
    }

    @Test
    void mapsInspectorConflictAndSelectionFailures() {
        assertProblem(new de.oopexpert.checkit.domain.UserSelectionUnavailableException(), 503,
                "USER_SELECTION_UNAVAILABLE");
        assertProblem(new FieldConflictException("INSPECTOR_VIA_MANAGER",
                java.util.List.of(new de.oopexpert.checkit.domain.FieldError("username", "INSPECTOR_VIA_MANAGER"))),
                409, "INSPECTOR_VIA_MANAGER");
        assertProblem(new FieldConflictException("ASSIGNMENT_ALREADY_EXISTS",
                java.util.List.of(new de.oopexpert.checkit.domain.FieldError("username", "ASSIGNMENT_ALREADY_EXISTS"))),
                409, "ASSIGNMENT_ALREADY_EXISTS");
    }

    @Test
    void mapsClientNotFoundThroughTheOrdinaryRandomRequestIdPath() {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        ExceptionMapper mapper = new ExceptionMapper(new JsonSupport());
        Context context = context(status, body);

        mapper.handle(new de.oopexpert.checkit.domain.NotFoundException("CLIENT_NOT_FOUND"), context);

        assertEquals(404, status.get());
        assertTrue(body.get().contains("\"code\":\"CLIENT_NOT_FOUND\""));
        assertTrue(body.get().matches("(?s).*\"requestId\":\"[0-9a-f]{8}\".*"), body.get());

        body.set(null);
        mapper.handleClientNotFound(context);

        assertEquals(404, status.get());
        assertTrue(body.get().contains("\"code\":\"CLIENT_NOT_FOUND\""));
        assertTrue(body.get().matches("(?s).*\"requestId\":\"[0-9a-f]{8}\".*"), body.get());
    }

    @Test
    void establishedNameAlreadyExistsValidationCodesUseConflictStatus() {
        assertProblem(new de.oopexpert.checkit.domain.ValidationException(
                java.util.List.of(new de.oopexpert.checkit.domain.FieldError("name", "NAME_TAKEN")),
                "CATEGORY_ALREADY_EXISTS"), 409, "CATEGORY_ALREADY_EXISTS");
        assertProblem(new de.oopexpert.checkit.domain.ValidationException(
                java.util.List.of(new de.oopexpert.checkit.domain.FieldError("username", "ASSIGNMENT_ALREADY_EXISTS"))),
                422, "VALIDATION_FAILED");
        assertProblem(new de.oopexpert.checkit.domain.ClientAlreadyExistsException(), 409, "CLIENT_ALREADY_EXISTS");
    }

    private static void assertProblem(Exception error, int expectedStatus, String expectedCode) {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        new ExceptionMapper(new JsonSupport()).handle(error, context(status, body));
        assertEquals(expectedStatus, status.get());
        assertTrue(body.get().contains("\"code\":\"" + expectedCode + "\""));
    }

    private static Context context(AtomicInteger status, AtomicReference<String> body) {
        return (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class},
                (proxy, method, args) -> {
                    if (method.getName().equals("status") && args[0] instanceof Integer value) status.set(value);
                    if (method.getName().equals("result") && args[0] instanceof String value) body.set(value);
                    return proxy;
                });
    }

    private static java.util.Set<String> fieldNames(JsonNode node) {
        java.util.Set<String> fields = new java.util.HashSet<>();
        node.fieldNames().forEachRemaining(fields::add);
        return fields;
    }
}
