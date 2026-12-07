package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.*;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.ClientRole;
import de.oopexpert.checkit.support.SliceHttpClient;
import de.oopexpert.checkit.support.TestApplication;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.*;

@Tag("server")
class CheckElementTypeHttpSliceTest {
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
    private static String quote(String value) { return "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""; }
    private static SliceHttpClient login(String name) { var client = new SliceHttpClient(app.httpPort()); assertEquals(200, client.login(name).statusCode()); return client; }
    private static void assertProblem(java.net.http.HttpResponse<String> response, int status, String code) {
        assertEquals(status, response.statusCode(), response.body()); assertTrue(response.body().contains("\"code\":\"" + code + "\""), response.body());
    }
    private record Invalid(String value, String field, String code) { }
}
