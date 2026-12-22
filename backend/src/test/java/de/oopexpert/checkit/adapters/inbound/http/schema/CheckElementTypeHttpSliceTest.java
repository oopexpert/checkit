package de.oopexpert.checkit.adapters.inbound.http.schema;

import static org.junit.jupiter.api.Assertions.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.support.SliceHttpClient;
import de.oopexpert.checkit.support.TestApplication;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.*;

@Tag("server")
class CheckElementTypeHttpSliceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static TestApplication app;
    private static String base;
    @BeforeAll static void start() { app = TestApplication.slice(); }
    @AfterAll static void stop() { app.close(); }
    @BeforeEach void reset() {
        app.clientRepository().reset(); app.clientRepository().create("Küche &+%; GmbH", ClientName.lookupKey("Küche &+%; GmbH"), "security_admin");
        base = "/api/clients/K%C3%BCche%20%26%2B%25%3B%20GmbH/check-element-types";
        app.checkElementTypeRepository().reset(); app.fakeClientAccess().reset();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        app.clientAssignment().setUsernames(List.of("manager", "inspector", "security_admin"));
        app.clientAssignment().setAdministrators(Set.of("security_admin"));
    }
    @Test void accessIsCheckedBeforeBodyAndForeignClientIsHidden() {
        var admin = login("security_admin"); assertEquals(403, admin.get(base).statusCode()); assertEquals(403, admin.post(base, "bad").statusCode());
        assertEquals(403, admin.put(base + "/missing", "not-json").statusCode());
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        assertEquals(403, login("inspector").post(base, "not-json").statusCode());
        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        var manager = login("manager"); assertEquals(404, manager.get(base).statusCode());
        String missing = base.replace("K%C3%BCche%20%26%2B%25%3B%20GmbH", "Missing");
        assertEquals(404, manager.get(missing).statusCode());
    }
    @Test void validatesListsCreatesUnitsAndProtectsCsrf() {
        var manager = login("manager");
        assertEquals(401, new SliceHttpClient(app.httpPort()).get(base).statusCode());
        assertEquals(200, manager.get(base).statusCode());
        assertProblem(manager.postWithoutCsrf(base, "{\"name\":\"A\"}"), 403, "CSRF_INVALID");
        for (var entry : List.of(new Invalid("", "name", "NAME_REQUIRED"), new Invalid("x".repeat(101), "name", "NAME_TOO_LONG"),
                new Invalid("new", "name", "NAME_RESERVED"), new Invalid("x", "unit", "UNIT_TOO_LONG"))) {
            String name = entry.field.equals("name") ? entry.value : "Valid";
            String unit = entry.field.equals("unit") ? entry.value.repeat(21) : "Stück";
            var response = manager.post(base, "{\"name\":" + quote(name) + ",\"unit\":" + quote(unit) + "}");
            assertProblem(response, 422, "VALIDATION_FAILED"); assertTrue(response.body().contains("\"field\":\"" + entry.field + "\"")
                    && response.body().contains("\"code\":\"" + entry.code + "\""), response.body());
        }
        var created = manager.post(base, "{\"name\":\" Büro \",\"unit\":\" Stück \"}");
        assertEquals(201, created.statusCode(), created.body()); assertTrue(created.body().contains("\"name\":\"Büro\"")
                && created.body().contains("\"unit\":\"Stück\"") && created.body().contains("\"version\":0"));
        assertFalse(created.body().contains("\"id\"")); assertTrue(created.headers().firstValue("Location").orElseThrow().endsWith("/check-element-types/B%C3%BCro"));
        assertProblem(manager.post(base, "{\"name\":\"BÜRO\"}"), 409, "CHECK_ELEMENT_TYPE_ALREADY_EXISTS");
        assertTrue(manager.post(base, "{\"name\":\"Ohne Einheit\",\"unit\":\"  \"}").body().contains("\"unit\":null"));
        assertFalse(manager.get(base).body().contains("\"id\""));
    }
    @Test void readsAndUpdatesTypeWithVersionAndStableNotFound() {
        var manager = login("manager");
        manager.post(base, "{\"name\":\"Fenster\",\"unit\":\"Stück\"}");
        String item = base + "/Fenster";
        assertTrue(manager.get(item).body().contains("\"version\":0"));
        var updated = manager.put(item, "{\"name\":\"Fenster neu\",\"unit\":\"m²\",\"version\":0}");
        assertEquals(200, updated.statusCode(), updated.body()); assertTrue(updated.body().contains("\"unit\":\"m²\"") && updated.body().contains("\"version\":1"));
        assertTrue(manager.get(base + "/Fenster%20neu").body().contains("\"unit\":\"m²\""));
        assertProblem(manager.put(base + "/Fenster%20neu", "{\"name\":\"Fenster neu\",\"unit\":null,\"version\":0}"), 409, "VERSION_CONFLICT");
        assertProblem(manager.get(item), 404, "CHECK_ELEMENT_TYPE_NOT_FOUND");
        assertProblem(manager.put(base + "/Missing", "{\"name\":\"Missing\",\"unit\":null,\"version\":0}"), 404, "CHECK_ELEMENT_TYPE_NOT_FOUND");
        var cleared = manager.put(base + "/Fenster%20neu", "{\"name\":\"Fenster neu\",\"unit\":\"\",\"version\":1}");
        assertEquals(200, cleared.statusCode(), cleared.body());
        assertTrue(manager.get(base + "/Fenster%20neu").body().contains("\"unit\":null"));
    }

    @Test void deletesTypeAfterAuthorizationAndReportsCategoryConflict() {
        var type = app.checkElementTypeRepository().create(1, de.oopexpert.checkit.domain.schema.CheckElementTypeName.from("Sauberkeit"), "Stück", "manager");
        List<String> categories = List.of("Zulu", "Ähre", "aBC", "Abc", "Öl", "Apfel", "Müller", "Beta", "Aal", "Zebra", "Ärger", "Gamma");
        app.checkElementTypeRepository().blockType(1, type.id(), categories);
        assertTrue(app.checkElementTypeRepository().findById(1, type.id()).isPresent());
        String item = base + "/Sauberkeit";
        app.checkElementTypeRepository().resetCalls();

        var anonymous = new SliceHttpClient(app.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.delete(item).statusCode());
        var adminResponse = login("security_admin").delete(item);
        assertProblem(adminResponse, 403, "FORBIDDEN");
        assertFalse(adminResponse.body().contains("references") || adminResponse.body().contains("Sanitär"));
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        var inspectorResponse = login("inspector").delete(item);
        assertProblem(inspectorResponse, 403, "FORBIDDEN");
        assertFalse(inspectorResponse.body().contains("references") || inspectorResponse.body().contains("Zulu"));
        var passwordResponse = login("password-change-required-admin").delete(item);
        assertProblem(passwordResponse, 403, "PASSWORD_CHANGE_REQUIRED");
        assertFalse(passwordResponse.body().contains("references") || passwordResponse.body().contains("Zulu"));
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        var manager = login("manager");
        assertProblem(manager.deleteWithoutCsrf(item), 403, "CSRF_INVALID");
        assertProblem(manager.deleteWithCsrf(item, "wrong"), 403, "CSRF_INVALID");
        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        String missing = item.replace("K%C3%BCche%20%26%2B%25%3B%20GmbH", "Missing");
        var foreign = manager.delete(item);
        var absent = manager.delete(missing);
        assertEquals(404, foreign.statusCode());
        assertEquals(foreign.statusCode(), absent.statusCode());
        assertEquals(normalizeRequestId(foreign.body()), normalizeRequestId(absent.body()));
        assertTrue(foreign.body().contains("CLIENT_NOT_FOUND"));
        assertEquals(List.of(), app.checkElementTypeRepository().calls());
        assertFalse(foreign.body().contains("references") || foreign.body().contains("Zulu"));

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        JsonNode conflict = json(login("manager").delete(item).body());
        assertEquals(409, conflict.path("status").asInt());
        assertEquals("CHECK_ELEMENT_TYPE_IN_USE", conflict.path("code").asText());
        assertEquals(12, conflict.path("total").asInt());
        assertEquals(10, conflict.path("references").size());
        assertEquals(List.of("Aal", "aBC", "Abc", "Ähre", "Apfel", "Ärger", "Beta", "Gamma", "Müller", "Öl"),
                java.util.stream.StreamSupport.stream(conflict.path("references").spliterator(), false)
                        .map(reference -> reference.path("name").asText()).toList());
        assertTrue(java.util.stream.StreamSupport.stream(conflict.path("references").spliterator(), false)
                .allMatch(reference -> reference.path("kind").asText().equals("CATEGORY")));
        assertFalse(conflict.toString().contains("\"id\""));
        assertEquals(List.of("findByNameKey", "delete", "findCategoryNamesUsing"), app.checkElementTypeRepository().calls());

        app.checkElementTypeRepository().resetCalls();
        var free = app.checkElementTypeRepository().create(1, de.oopexpert.checkit.domain.schema.CheckElementTypeName.from("Fenster"), null, "manager");
        String freePath = base + "/Fenster";
        var removed = login("manager").delete(freePath);
        assertEquals(204, removed.statusCode(), removed.body());
        assertEquals("", removed.body());
        assertProblem(login("manager").delete(freePath), 404, "CHECK_ELEMENT_TYPE_NOT_FOUND");
        assertEquals("Fenster", app.checkElementTypeRepository().create(1,
                de.oopexpert.checkit.domain.schema.CheckElementTypeName.from("Fenster"), null, "manager").name().value());
    }

    private static JsonNode json(String body) {
        try { return JSON.readTree(body); }
        catch (Exception failure) { throw new AssertionError("Invalid JSON response: " + body, failure); }
    }
    private static String normalizeRequestId(String body) {
        return body.replaceAll("\"requestId\":\"[0-9a-f]{8}\"", "\"requestId\":\"<normalized>\"");
    }
    private static String quote(String value) { return "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""; }
    private static SliceHttpClient login(String name) { var client = new SliceHttpClient(app.httpPort()); assertEquals(200, client.login(name).statusCode()); return client; }
    private static void assertProblem(java.net.http.HttpResponse<String> response, int status, String code) {
        assertEquals(status, response.statusCode(), response.body()); assertTrue(response.body().contains("\"code\":\"" + code + "\""), response.body());
    }
    private record Invalid(String value, String field, String code) { }
}
