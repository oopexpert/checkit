package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.CategoryName;
import de.oopexpert.checkit.domain.CheckElementTypeName;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.ClientRole;
import de.oopexpert.checkit.domain.Importance;
import de.oopexpert.checkit.support.SliceHttpClient;
import de.oopexpert.checkit.support.TestApplication;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("server")
class CategoryTypeHttpSliceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static TestApplication app;
    private static String base;

    @BeforeAll static void start() { app = TestApplication.slice(); }
    @AfterAll static void stop() { app.close(); }

    @BeforeEach
    void reset() {
        app.clientRepository().reset();
        app.clientRepository().create("Küche &+%; GmbH", ClientName.lookupKey("Küche &+%; GmbH"), "security_admin");
        app.categoryRepository().reset();
        app.categoryRepository().create(1, "Sanitär", "manager");
        app.checkElementTypeRepository().reset();
        app.checkElementTypeRepository().create(1, CheckElementTypeName.from("Sauberkeit"), "Stück", "manager");
        app.categoryTypeRepository().reset();
        app.fakeClientAccess().reset();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        app.clientAssignment().setUsernames(List.of("manager", "inspector", "security_admin"));
        app.clientAssignment().setAdministrators(Set.of("security_admin"));
        base = "/api/clients/K%C3%BCche%20%26%2B%25%3B%20GmbH/categories/Sanit%C3%A4r/check-element-types";
    }

    @Test
    void accessMatrixForEveryRouteChecksPermissionBeforeBodyAndLookup() {
        String item = base + "/Sauberkeit";
        SliceHttpClient anonymous = new SliceHttpClient(app.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.get(base).statusCode());
        assertEquals(401, anonymous.post(base, "{}").statusCode());
        assertEquals(401, anonymous.put(item, "{}").statusCode());

        SliceHttpClient administrator = login("security_admin");
        assertProblem(administrator.get(base), 403, "FORBIDDEN");
        assertProblem(administrator.post(base, "not-json"), 403, "FORBIDDEN");
        assertProblem(administrator.put(item, "not-json"), 403, "FORBIDDEN");
        SliceHttpClient forcedChange = login("password-change-required-admin");
        assertProblem(forcedChange.get(base), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(forcedChange.post(base, "not-json"), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(forcedChange.put(item, "not-json"), 403, "PASSWORD_CHANGE_REQUIRED");

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        SliceHttpClient inspector = login("inspector");
        assertProblem(inspector.get(base), 403, "FORBIDDEN");
        assertProblem(inspector.post(base, "not-json"), 403, "FORBIDDEN");
        assertProblem(inspector.put(item, "not-json"), 403, "FORBIDDEN");
        assertEquals(List.of(), app.categoryTypeRepository().calls());

        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        SliceHttpClient foreignManager = login("manager");
        for (String method : List.of("GET", "POST", "PUT")) {
            HttpResponse<String> foreign = request(foreignManager, method, base);
            HttpResponse<String> missing = request(foreignManager, method, base.replace("K%C3%BCche%20%26%2B%25%3B%20GmbH", "Missing"));
            assertEquivalentClientNotFound(foreign, missing);
        }
    }

    @Test
    void requiresCsrfForCreateAndChangeAndDoesNotMutate() {
        SliceHttpClient manager = login("manager");
        String create = "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}";
        assertProblem(manager.postWithoutCsrf(base, create), 403, "CSRF_INVALID");
        assertProblem(manager.postWithCsrf(base, create, "wrong"), 403, "CSRF_INVALID");
        assertEquals(201, manager.post(base, create).statusCode());
        String item = base + "/Sauberkeit";
        assertProblem(manager.putWithoutCsrf(item, "{\"importance\":6,\"version\":0}"), 403, "CSRF_INVALID");
        assertProblem(manager.putWithCsrf(item, "{\"importance\":6,\"version\":0}", "wrong"), 403, "CSRF_INVALID");
        assertEquals(5, number(manager.get(base).body(), "checkElementTypes", 0, "importance"));
    }

    @Test
    void reportsFormalErrorsAndReadsJsonNumbersWithoutCoercion() {
        SliceHttpClient manager = login("manager");
        assertFieldProblem(manager.post(base, "{\"importance\":null}"), 422, "checkElementType", "CHECK_ELEMENT_TYPE_REQUIRED");
        assertFieldProblem(manager.post(base, "{\"checkElementType\":\"Sauberkeit\"}"), 422, "importance", "IMPORTANCE_REQUIRED");
        JsonNode missingBoth = json(manager.post(base, "{}").body());
        assertEquals(422, missingBoth.path("status").asInt());
        assertField(missingBoth, 0, "checkElementType", "CHECK_ELEMENT_TYPE_REQUIRED", null, null);
        assertField(missingBoth, 1, "importance", "IMPORTANCE_REQUIRED", null, null);
        for (String value : List.of("2.5", "1e1", "\"5\"", "true", "0", "11", "-1",
                "999999999999999999999999999999999")) {
            JsonNode problem = json(manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":" + value + "}").body());
            assertEquals(422, problem.path("status").asInt(), problem.toString());
            assertField(problem, 0, "importance", "IMPORTANCE_OUT_OF_RANGE", 1, 10);
        }
        assertFieldProblem(manager.post(base, "{\"checkElementType\":\"Missing\",\"importance\":5}"), 422,
                "checkElementType", "CHECK_ELEMENT_TYPE_UNKNOWN");
    }

    @Test
    void createsAndListsWithoutIdentifiersAndReportsCategoryAndAssignmentNotFound() {
        SliceHttpClient manager = login("manager");
        HttpResponse<String> created = manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}");
        assertEquals(201, created.statusCode(), created.body());
        assertTrue(created.headers().firstValue("Location").orElseThrow().endsWith(
                "/categories/Sanit%C3%A4r/check-element-types/Sauberkeit"));
        assertTrue(created.body().contains("\"name\":\"Sauberkeit\"") && created.body().contains("\"unit\":\"Stück\"")
                && created.body().contains("\"importance\":5") && created.body().contains("\"version\":0"));
        assertFalse(created.body().contains("\"id\""));
        String list = manager.get(base).body();
        assertTrue(list.contains("\"category\":{\"name\":\"Sanitär\"}") && list.contains("\"checkElementTypes\""));
        assertFalse(list.contains("\"id\""));
        assertProblem(manager.get(base.replace("Sanit%C3%A4r", "Missing")), 404, "CATEGORY_NOT_FOUND");
        assertProblem(manager.put(base + "/Missing", "{\"importance\":6,\"version\":0}"), 404, "CATEGORY_TYPE_NOT_FOUND");
    }

    @Test
    void duplicateDoesNotReplaceExistingImportanceAndForeignTenantTypeIsUnknown() {
        SliceHttpClient manager = login("manager");
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}").statusCode());
        JsonNode duplicate = json(manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":9}").body());
        assertEquals(409, duplicate.path("status").asInt());
        assertEquals("CATEGORY_TYPE_ALREADY_EXISTS", duplicate.path("code").asText());
        assertField(duplicate, 0, "checkElementType", "CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED", null, null);
        assertEquals(5, number(manager.get(base).body(), "checkElementTypes", 0, "importance"));

        app.clientRepository().create("Anderer", ClientName.lookupKey("Anderer"), "security_admin");
        app.checkElementTypeRepository().create(2, CheckElementTypeName.from("Fremd"), "Stück", "manager");
        assertFieldProblem(manager.post(base, "{\"checkElementType\":\"Fremd\",\"importance\":4}"), 422,
                "checkElementType", "CHECK_ELEMENT_TYPE_UNKNOWN");
    }

    @Test
    void changesImportanceNoOpIgnoresVersionAndRejectsStaleVersion() {
        SliceHttpClient manager = login("manager");
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}").statusCode());
        String item = base + "/Sauberkeit";
        HttpResponse<String> updated = manager.put(item, "{\"importance\":6,\"version\":0}");
        assertEquals(200, updated.statusCode(), updated.body());
        assertTrue(updated.body().contains("\"importance\":6") && updated.body().contains("\"version\":1"));
        HttpResponse<String> noOp = manager.put(item, "{\"importance\":6,\"version\":0}");
        assertEquals(200, noOp.statusCode(), noOp.body());
        assertTrue(noOp.body().contains("\"version\":1"));
        app.categoryTypeRepository().changeBetweenRequests(1, 1, "Sauberkeit");
        assertProblem(manager.put(item, "{\"importance\":7,\"version\":1}"), 409, "VERSION_CONFLICT");
    }

    private static HttpResponse<String> request(SliceHttpClient client, String method, String path) {
        return switch (method) {
            case "GET" -> client.get(path);
            case "POST" -> client.post(path, "not-json");
            default -> client.put(path + "/Sauberkeit", "not-json");
        };
    }

    private static void assertEquivalentClientNotFound(HttpResponse<String> foreign, HttpResponse<String> missing) {
        assertProblem(foreign, 404, "CLIENT_NOT_FOUND");
        assertEquals(missing.statusCode(), foreign.statusCode());
        assertEquals(missing.headers().firstValue("Content-Type"), foreign.headers().firstValue("Content-Type"));
        assertEquals(normalizeRequestId(missing.body()), normalizeRequestId(foreign.body()));
    }

    private static String normalizeRequestId(String body) {
        return body.replaceAll("\"requestId\":\"[0-9a-f]{8}\"", "\"requestId\":\"<normalized>\"");
    }

    private static int number(String body, String array, int index, String field) {
        return json(body).path(array).get(index).path(field).asInt();
    }

    private static JsonNode json(String body) {
        try { return JSON.readTree(body); }
        catch (Exception failure) { throw new AssertionError("Ungültige JSON-Antwort: " + body, failure); }
    }

    private static void assertFieldProblem(HttpResponse<String> response, int status, String field, String code) {
        assertEquals(status, response.statusCode(), response.body());
        assertField(json(response.body()), 0, field, code, null, null);
    }

    private static void assertField(JsonNode problem, int index, String field, String code, Integer min, Integer max) {
        JsonNode error = problem.path("fieldErrors").get(index);
        assertEquals(field, error.path("field").asText(), problem.toString());
        assertEquals(code, error.path("code").asText(), problem.toString());
        if (min != null) assertEquals(min.intValue(), error.path("params").path("min").asInt());
        if (max != null) assertEquals(max.intValue(), error.path("params").path("max").asInt());
    }

    private static SliceHttpClient login(String username) {
        SliceHttpClient client = new SliceHttpClient(app.httpPort());
        assertEquals(200, client.login(username).statusCode());
        return client;
    }

    private static void assertProblem(HttpResponse<String> response, int status, String code) {
        assertEquals(status, response.statusCode(), response.body());
        assertTrue(response.body().contains("\"code\":\"" + code + "\""), response.body());
    }
}
