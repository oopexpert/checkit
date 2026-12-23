package de.oopexpert.checkit.adapters.inbound.http.schema;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.schema.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.schema.CheckElementType;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.schema.Importance;
import de.oopexpert.checkit.domain.schema.Level;
import de.oopexpert.checkit.domain.schema.UnitUnderTestName;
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
class CheckElementHttpSliceTest {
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
        app.checkElementTypeRepository().create(1, CheckElementTypeName.from("Zebra"), "Stück", "manager");
        app.checkElementTypeRepository().create(1, CheckElementTypeName.from("Ähre &"), "m²", "manager");
        app.categoryTypeRepository().reset();
        app.categoryTypeRepository().create(1, 1, new CheckElementType(1, CheckElementTypeName.from("Sauberkeit"), "Stück", 0),
                Importance.rehydrate(1), Level.rehydrate(5), "manager");
        app.categoryTypeRepository().create(1, 1, new CheckElementType(2, CheckElementTypeName.from("Zebra"), "Stück", 0),
                Importance.rehydrate(1), Level.rehydrate(5), "manager");
        app.categoryTypeRepository().create(1, 1, new CheckElementType(3, CheckElementTypeName.from("Ähre &"), "m²", 0),
                Importance.rehydrate(1), Level.rehydrate(5), "manager");
        app.unitUnderTestRepository().reset();
        app.unitUnderTestRepository().setCategoryName(1, "Sanitär");
        app.unitUnderTestRepository().create(1, 1, UnitUnderTestName.from("WC"), "manager");
        app.checkElementRepository().reset();
        app.fakeClientAccess().reset();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        app.clientAssignment().setUsernames(List.of("manager", "inspector", "security_admin"));
        app.clientAssignment().setAdministrators(Set.of("security_admin"));
        base = "/api/clients/K%C3%BCche%20%26%2B%25%3B%20GmbH/units-under-test/WC/check-elements";
    }

    @Test
    void accessMatrixCoversEveryRouteAndChecksPermissionBeforeBodyAndLookup() {
        String item = base + "/Sauberkeit";
        SliceHttpClient anonymous = new SliceHttpClient(app.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.get(base).statusCode());
        assertEquals(401, anonymous.post(base, "{}").statusCode());
        assertEquals(401, anonymous.put(item, "{}").statusCode());
        assertEquals(401, anonymous.delete(item).statusCode());

        List<String> categoryTypeCallsBeforeDeniedRequests = app.categoryTypeRepository().calls();
        SliceHttpClient administrator = login("security_admin");
        for (String method : List.of("GET", "POST", "PUT", "DELETE")) {
            assertProblem(request(administrator, method, base, "not-json"), 403, "FORBIDDEN");
        }
        SliceHttpClient passwordChange = login("password-change-required-admin");
        for (String method : List.of("GET", "POST", "PUT", "DELETE")) {
            assertProblem(request(passwordChange, method, base, "not-json"), 403, "PASSWORD_CHANGE_REQUIRED");
        }

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        SliceHttpClient inspector = login("inspector");
        for (String method : List.of("GET", "POST", "PUT", "DELETE")) {
            assertProblem(request(inspector, method, base, "not-json"), 403, "FORBIDDEN");
        }
        assertTrue(app.checkElementRepository().calls().isEmpty());
        assertEquals(categoryTypeCallsBeforeDeniedRequests, app.categoryTypeRepository().calls());

        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        SliceHttpClient foreign = login("manager");
        String absentClient = base.replace("K%C3%BCche%20%26%2B%25%3B%20GmbH", "Missing");
        for (String method : List.of("GET", "POST", "PUT", "DELETE")) {
            assertEquivalentClientNotFound(request(foreign, method, base, "not-json"),
                    request(foreign, method, absentClient, "not-json"));
        }
    }

    @Test
    void requiresCsrfForEveryMutationVerb() {
        SliceHttpClient manager = login("manager");
        assertProblem(manager.postWithoutCsrf(base, "{\"checkElementType\":\"Sauberkeit\"}"), 403, "CSRF_INVALID");
        assertProblem(manager.postWithCsrf(base, "{\"checkElementType\":\"Sauberkeit\"}", "wrong"), 403, "CSRF_INVALID");
        String item = base + "/Sauberkeit";
        assertProblem(manager.putWithoutCsrf(item, "{\"defaultQuantity\":3,\"version\":0}"), 403, "CSRF_INVALID");
        assertProblem(manager.putWithCsrf(item, "{\"defaultQuantity\":3,\"version\":0}", "wrong"), 403, "CSRF_INVALID");
        assertProblem(manager.deleteWithoutCsrf(item), 403, "CSRF_INVALID");
        assertProblem(manager.deleteWithCsrf(item, "wrong"), 403, "CSRF_INVALID");
        assertTrue(app.checkElementRepository().calls().isEmpty());
    }

    @Test
    void validatesFormalErrorsAndStrictJsonNumberForms() {
        SliceHttpClient manager = login("manager");
        JsonNode missingTypeAndInvalidMax = json(manager.post(base, "{\"defaultQuantity\":0.0000001}").body());
        assertEquals(422, missingTypeAndInvalidMax.path("status").asInt());
        assertField(missingTypeAndInvalidMax, 0, "checkElementType", "CHECK_ELEMENT_TYPE_REQUIRED", null, null);
        assertMaxField(missingTypeAndInvalidMax, 1);

        List<String> invalidValues = List.of("0", "1e1", "10e0", "1E+1", "1.0E1", "\"5\"", "true",
                "{\"value\":5}", "[]", "NaN", "Infinity", "1E+400", "1E+99999999999",
                "1e-99999999999", "0.0000001", "1000000.000001", "-3", "-0", "00012", "9".repeat(2_000));
        for (String value : invalidValues) {
            HttpResponse<String> response = manager.post(base,
                    "{\"checkElementType\":\"Sauberkeit\",\"defaultQuantity\":" + value + "}");
            if (value.equals("00012")) assertProblem(response, 422, "VALIDATION_FAILED");
            else assertMaxFieldProblem(response);
        }
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"defaultQuantity\":1}").statusCode());
        for (String value : invalidValues) {
            HttpResponse<String> response = manager.put(base + "/Sauberkeit",
                    "{\"defaultQuantity\":" + value + ",\"version\":0}");
            if (value.equals("00012")) assertProblem(response, 422, "VALIDATION_FAILED");
            else assertMaxFieldProblem(response);
        }
        assertEquals(204, manager.delete(base + "/Sauberkeit").statusCode());
        assertMaxFieldProblem(manager.post(base,
                "{\"checkElementType\":\"Sauberkeit\",\"defaultQuantity\":5,\"defaultQuantity\":1e1}"));
        assertMaxFieldProblem(manager.post(base,
                "{\"checkElementType\":\"Sauberkeit\",\"defaultQuantity\":1e1,\"defaultQuantity\":5}"));
        assertMaxFieldProblem(manager.post(base,
                "{\"checkElementType\":\"Sauberkeit\",\"defaultQuantity\":1e1}"));
        assertMaxFieldProblem(manager.put(base + "/Sauberkeit", "{\"defaultQuantity\":1e1,\"version\":0}"));
        assertMaxFieldProblem(manager.put(base + "/Sauberkeit",
                "{\"defaultQuantity\":5,\"defaultQuantity\":1e1,\"version\":0}"));
        assertMaxFieldProblem(manager.put(base + "/Sauberkeit",
                "{\"defaultQuantity\":1e1,\"defaultQuantity\":5,\"version\":0}"));
        for (String value : List.of("12", "12.5", "12.50")) {
            HttpResponse<String> valid = manager.post(base,
                    "{\"checkElementType\":\"Sauberkeit\",\"defaultQuantity\":" + value + "}");
            assertEquals(201, valid.statusCode(), valid.body());
            String expected = value.equals("12.50") ? "12.5" : value;
            assertTrue(valid.body().contains("\"defaultQuantity\":" + expected + ","), valid.body());
            assertEquals(204, manager.delete(base + "/Sauberkeit").statusCode());
        }
        for (String value : List.of("12", "12.5", "12.50")) {
            assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"defaultQuantity\":1}").statusCode());
            HttpResponse<String> changed = manager.put(base + "/Sauberkeit", "{\"defaultQuantity\":" + value + ",\"version\":0}");
            assertEquals(200, changed.statusCode(), changed.body());
            String expected = value.equals("12.50") ? "12.5" : value;
            assertTrue(changed.body().contains("\"defaultQuantity\":" + expected + ","), changed.body());
            assertEquals(204, manager.delete(base + "/Sauberkeit").statusCode());
        }
        HttpResponse<String> noDefault = manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"defaultQuantity\":null}");
        assertEquals(201, noDefault.statusCode(), noDefault.body());
        assertTrue(noDefault.body().contains("\"defaultQuantity\":null"), noDefault.body());
        HttpResponse<String> omittedMax = manager.post(base, "{\"checkElementType\":\"Ähre &\"}");
        assertEquals(201, omittedMax.statusCode(), omittedMax.body());
        assertTrue(omittedMax.headers().firstValue("Location").orElseThrow().endsWith("/check-elements/%C3%84hre%20%26"));
        assertTrue(omittedMax.body().contains("\"defaultQuantity\":null"), omittedMax.body());
    }

    @Test
    void rejectsExponentNotationWhenCreating() {
        SliceHttpClient manager = login("manager");
        assertMaxFieldProblem(manager.post(base,
                "{\"checkElementType\":\"Sauberkeit\",\"defaultQuantity\":1e1}"));
    }

    @Test
    void rejectsExponentNotationWhenChanging() {
        SliceHttpClient manager = login("manager");
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"defaultQuantity\":1}").statusCode());
        assertMaxFieldProblem(manager.put(base + "/Sauberkeit", "{\"defaultQuantity\":1e1,\"version\":0}"));
    }

    @Test
    void createsListsChangesClearsAndRemovesWithoutExposingIds() {
        SliceHttpClient manager = login("manager");
        HttpResponse<String> created = manager.post(base,
                "{\"checkElementType\":\"Sauberkeit\",\"defaultQuantity\":12.50}");
        assertEquals(201, created.statusCode(), created.body());
        assertTrue(created.headers().firstValue("Location").orElseThrow().endsWith("/check-elements/Sauberkeit"));
        assertTrue(created.body().contains("\"checkElementType\":\"Sauberkeit\"")
                && created.body().contains("\"unit\":\"Stück\"") && created.body().contains("\"version\":0"));
        assertFalse(created.body().contains("\"id\""));
        HttpResponse<String> list = manager.get(base);
        assertEquals(200, list.statusCode());
        JsonNode unit = json(list.body()).path("unitUnderTest");
        assertEquals("WC", unit.path("name").asText());
        assertEquals("Sanitär", unit.path("category").path("name").asText());
        assertFalse(list.body().contains("\"id\""));
        assertEquals(12.5, json(list.body()).path("checkElements").get(0).path("defaultQuantity").asDouble());

        String item = base + "/Sauberkeit";
        HttpResponse<String> noOp = manager.put(item, "{\"defaultQuantity\":12.500,\"version\":0}");
        assertEquals(200, noOp.statusCode(), noOp.body());
        assertTrue(noOp.body().contains("\"defaultQuantity\":12.5,") && noOp.body().contains("\"version\":0"));
        HttpResponse<String> changedToWhole = manager.put(item, "{\"defaultQuantity\":12,\"version\":0}");
        assertEquals(200, changedToWhole.statusCode(), changedToWhole.body());
        assertTrue(changedToWhole.body().contains("\"defaultQuantity\":12,") && changedToWhole.body().contains("\"version\":1"));
        HttpResponse<String> changedToFraction = manager.put(item, "{\"defaultQuantity\":12.5,\"version\":1}");
        assertEquals(200, changedToFraction.statusCode(), changedToFraction.body());
        assertTrue(changedToFraction.body().contains("\"defaultQuantity\":12.5,") && changedToFraction.body().contains("\"version\":2"));
        HttpResponse<String> sameFraction = manager.put(item, "{\"defaultQuantity\":12.50,\"version\":2}");
        assertEquals(200, sameFraction.statusCode(), sameFraction.body());
        assertTrue(sameFraction.body().contains("\"defaultQuantity\":12.5,") && sameFraction.body().contains("\"version\":2"));
        HttpResponse<String> changed = manager.put(item, "{\"defaultQuantity\":12.75,\"version\":2}");
        assertEquals(200, changed.statusCode(), changed.body());
        assertTrue(changed.body().contains("\"defaultQuantity\":12.75,") && changed.body().contains("\"version\":3"), changed.body());
        HttpResponse<String> unchanged = manager.put(item, "{\"defaultQuantity\":12.750,\"version\":3}");
        assertEquals(200, unchanged.statusCode(), unchanged.body());
        assertTrue(unchanged.body().contains("\"version\":3"));
        assertFieldProblem(manager.put(item, "{\"version\":3}"), "defaultQuantity", "DEFAULT_QUANTITY_REQUIRED", null, null);
        HttpResponse<String> cleared = manager.put(item, "{\"defaultQuantity\":null,\"version\":3}");
        assertEquals(200, cleared.statusCode(), cleared.body());
        assertTrue(cleared.body().contains("\"defaultQuantity\":null") && cleared.body().contains("\"version\":4"));
        app.checkElementRepository().changeBetweenRequests(1, 1, "Sauberkeit");
        assertProblem(manager.put(item, "{\"defaultQuantity\":7,\"version\":2}"), 409, "VERSION_CONFLICT");

        HttpResponse<String> removed = manager.delete(item);
        assertEquals(204, removed.statusCode());
        assertTrue(removed.body().isEmpty());
        assertProblem(manager.delete(item), 404, "CHECK_ELEMENT_NOT_FOUND");
    }

    @Test
    void rejectsUnassignedTypesAndReportsMissingUnitAndElement() {
        SliceHttpClient manager = login("manager");
        app.clientRepository().create("Anderer", ClientName.lookupKey("Anderer"), "security_admin");
        app.checkElementTypeRepository().create(2, CheckElementTypeName.from("Fremd"), "Stück", "manager");
        assertFieldProblem(manager.post(base, "{\"checkElementType\":\"Fremd\"}"),
                "checkElementType", "CHECK_ELEMENT_TYPE_UNKNOWN", null, null);
        app.categoryRepository().create(1, "Flur", "manager");
        app.checkElementTypeRepository().create(1, CheckElementTypeName.from("Andere Kategorie"), "m²", "manager");
        app.categoryTypeRepository().create(1, 2,
                new CheckElementType(3, CheckElementTypeName.from("Andere Kategorie"), "m²", 0),
                Importance.rehydrate(1), Level.rehydrate(5), "manager");
        assertFieldProblem(manager.post(base, "{\"checkElementType\":\"Andere Kategorie\"}"),
                "checkElementType", "CHECK_ELEMENT_TYPE_UNKNOWN", null, null);
        String missingUnit = "/api/clients/K%C3%BCche%20%26%2B%25%3B%20GmbH/units-under-test/Missing/check-elements";
        assertProblem(manager.get(missingUnit), 404, "UNIT_UNDER_TEST_NOT_FOUND");
        assertProblem(manager.put(base + "/Missing", "{\"defaultQuantity\":5,\"version\":0}"), 404, "CHECK_ELEMENT_NOT_FOUND");
        assertProblem(manager.delete(base + "/Missing"), 404, "CHECK_ELEMENT_NOT_FOUND");
    }

    @Test
    void reportsDuplicateConflictWithFieldCodeAndKeepsExistingValue() {
        SliceHttpClient manager = login("manager");
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"defaultQuantity\":8}").statusCode());
        JsonNode conflict = json(manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"defaultQuantity\":9}").body());
        assertEquals(409, conflict.path("status").asInt());
        assertEquals("CHECK_ELEMENT_ALREADY_EXISTS", conflict.path("code").asText());
        assertField(conflict, 0, "checkElementType", "CHECK_ELEMENT_ALREADY_PRESENT", null, null);
        assertTrue(manager.get(base).body().contains("\"defaultQuantity\":8"));
    }

    @Test
    void managerCanRemoveAutoCreatedCheckElement() {
        SliceHttpClient manager = login("manager");
        var created = followedUp(4);
        assertTrue(app.checkElementRepository().isAutoCreated(created.id()));
        assertTrue(manager.get(base).body().contains("\"defaultQuantity\":4"), "der Manager sieht die nachgefuehrte Zeile");

        HttpResponse<String> removed = manager.delete(base + "/Sauberkeit");

        assertEquals(204, removed.statusCode());
        assertFalse(manager.get(base).body().contains("Sauberkeit"), "Standardmenge geleert");
    }

    @Test
    void managerChangeOfAutoCreatedRowMarksItManual() {
        SliceHttpClient manager = login("manager");
        var created = followedUp(4);

        assertEquals(200, manager.put(base + "/Sauberkeit", "{\"defaultQuantity\":4,\"version\":0}").statusCode());
        assertTrue(app.checkElementRepository().isAutoCreated(created.id()), "Speichern ohne Aenderung markiert nicht um");

        HttpResponse<String> changed = manager.put(base + "/Sauberkeit", "{\"defaultQuantity\":6,\"version\":0}");
        assertEquals(200, changed.statusCode(), changed.body());
        assertTrue(changed.body().contains("\"version\":1"), changed.body());
        assertFalse(app.checkElementRepository().isAutoCreated(created.id()), "Pflege durch den Manager macht die Zeile manuell");
    }

    private de.oopexpert.checkit.domain.schema.CheckElement followedUp(int quantity) {
        CategoryTypeAssignment assignment = app.categoryTypeRepository().findByTypeNameKey(1, 1, "sauberkeit").orElseThrow();
        return app.checkElementRepository().followUp(1, 1, assignment, java.math.BigDecimal.valueOf(quantity), "inspector");
    }
    private static HttpResponse<String> request(SliceHttpClient client, String method, String path, String body) {
        return switch (method) {
            case "GET" -> client.get(path);
            case "POST" -> client.post(path, body);
            case "PUT" -> client.put(path + "/Sauberkeit", body);
            default -> client.delete(path + "/Sauberkeit");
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

    private static JsonNode json(String body) {
        try { return JSON.readTree(body); }
        catch (Exception failure) { throw new AssertionError("Ungültige JSON-Antwort: " + body, failure); }
    }

    private static void assertMaxFieldProblem(HttpResponse<String> response) {
        assertProblem(response, 422, "VALIDATION_FAILED");
        assertMaxField(json(response.body()), 0);
    }

    private static void assertMaxField(JsonNode problem, int index) {
        JsonNode error = problem.path("fieldErrors").get(index);
        assertTrue(error != null, "Feldfehler fehlt: " + problem);
        assertEquals("defaultQuantity", error.path("field").asText());
        assertEquals("DEFAULT_QUANTITY_OUT_OF_RANGE", error.path("code").asText());
        assertTrue(error.path("params").has("min") && error.path("params").has("max")
                && error.path("params").has("maxDecimals"), error.toString());
        assertEquals(0, error.path("params").path("min").asInt());
        assertEquals(1_000_000, error.path("params").path("max").asInt());
        assertEquals(6, error.path("params").path("maxDecimals").asInt());
    }

    private static void assertFieldProblem(HttpResponse<String> response, String field, String code, Integer min, Integer max) {
        assertProblem(response, 422, "VALIDATION_FAILED");
        assertField(json(response.body()), 0, field, code, min, max);
    }

    private static void assertField(JsonNode problem, int index, String field, String code, Integer min, Integer max) {
        JsonNode error = problem.path("fieldErrors").get(index);
        assertTrue(error != null, "Feldfehler fehlt: " + problem);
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
