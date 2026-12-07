package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.ClientRole;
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
class CategoryHttpSliceTest {
    private static TestApplication application;
    private static String base;

    @BeforeAll static void startSlice() { application = TestApplication.slice(); }
    @AfterAll static void stopSlice() { application.close(); }

    @BeforeEach void resetState() {
        application.clientRepository().reset();
        application.clientRepository().create("Küche &+%; GmbH", ClientName.lookupKey("Küche &+%; GmbH"), "security_admin");
        base = "/api/clients/K%C3%BCche%20%26%2B%25%3B%20GmbH/categories";
        application.categoryRepository().reset();
        application.checkElementTypeRepository().reset();
        application.fakeClientAccess().reset();
        application.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        application.clientAssignment().setUsernames(List.of("manager", "inspector", "security_admin"));
        application.clientAssignment().setAdministrators(Set.of("security_admin"));
    }

    @Test void requiresManagerHidesForeignClientAndChecksPermissionBeforeBody() {
        var anonymous = new SliceHttpClient(application.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.get(base).statusCode());
        assertEquals(401, anonymous.post(base, "{}").statusCode());

        var admin = login("security_admin");
        assertProblem(admin.get(base), 403, "FORBIDDEN");
        assertProblem(admin.post(base, "{}"), 403, "FORBIDDEN");
        assertProblem(login("password-change-required-admin").get(base), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(login("password-change-required-admin").post(base, "{}"), 403, "PASSWORD_CHANGE_REQUIRED");

        application.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        var inspector = login("inspector");
        assertProblem(inspector.get(base), 403, "FORBIDDEN");
        assertProblem(inspector.post(base, "not-json"), 403, "FORBIDDEN");

        application.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        var manager = login("manager");
        assertEquivalent404(manager, base, base.replace("K%C3%BCche%20%26%2B%25%3B%20GmbH", "Missing"), "GET");
        assertEquivalent404(manager, base, base.replace("K%C3%BCche%20%26%2B%25%3B%20GmbH", "Missing"), "POST");
        assertProblem(manager.post(base, "not-json"), 404, "CLIENT_NOT_FOUND");
    }

    @Test void listsAndCreatesWithValidationDuplicateConflictAndCsrfProtection() {
        var manager = login("manager");
        var emptyList = manager.get(base);
        assertEquals(200, emptyList.statusCode(), emptyList.body());
        assertTrue(emptyList.body().contains("\"client\":") && emptyList.body().contains("\"categories\":[]"),
                emptyList.body());
        assertProblem(manager.postWithoutCsrf(base, "{\"name\":\"No CSRF\"}"), 403, "CSRF_INVALID");
        assertProblem(manager.postWithCsrf(base, "{\"name\":\"No CSRF\"}", "wrong"), 403, "CSRF_INVALID");
        assertTrue(application.categoryRepository().findAllByClient(1).isEmpty());

        for (var invalid : List.of(new InvalidName("", "NAME_REQUIRED"), new InvalidName("x".repeat(101), "NAME_TOO_LONG"),
                new InvalidName("bad/name", "NAME_INVALID"), new InvalidName("new", "NAME_RESERVED"))) {
            var response = manager.post(base, "{\"name\":" + quote(invalid.name()) + "}");
            assertProblem(response, 422, "VALIDATION_FAILED");
            assertTrue(response.body().contains("\"field\":\"name\"")
                    && response.body().contains("\"code\":\"" + invalid.code() + "\""), response.body());
        }

        var created = manager.post(base, "{\"name\":\" Büro \"}");
        assertEquals(201, created.statusCode(), created.body());
        assertTrue(created.headers().firstValue("Location").orElseThrow().endsWith("/categories/B%C3%BCro"));
        assertTrue(created.body().contains("\"name\":\"Büro\"") && created.body().contains("\"version\":0"));
        assertFalse(created.body().contains("\"id\""));
        var duplicate = manager.post(base, "{\"name\":\"BÜRO\"}");
        assertProblem(duplicate, 409, "CATEGORY_ALREADY_EXISTS");
        assertTrue(duplicate.body().contains("\"field\":\"name\"")
                && duplicate.body().contains("\"code\":\"NAME_TAKEN\""), duplicate.body());
        var sorted = manager.get(base);
        assertTrue(sorted.body().indexOf("Büro") >= 0 && sorted.body().indexOf("version") >= 0, sorted.body());
        assertFalse(sorted.body().contains("\"id\""));
    }

    @Test void findsAndRenamesWithAuthorizationValidationVersionAndNotFoundContracts() {
        var manager = login("manager");
        var created = manager.post(base, "{\"name\":\"Büro\"}");
        assertEquals(201, created.statusCode());
        assertEquals(201, manager.post(base, "{\"name\":\"Küche\"}").statusCode());
        String path = base + "/B%C3%BCro";
        assertEquals(200, manager.get(path).statusCode());
        assertTrue(manager.get(path).body().contains("\"name\":\"Büro\""));
        assertProblem(manager.putWithoutCsrf(path, "{\"name\":\"Neu\",\"version\":0}"), 403, "CSRF_INVALID");
        assertProblem(manager.put(path, "{\"name\":\"bad/name\",\"version\":0}"), 422, "VALIDATION_FAILED");
        var caseChange = manager.put(path, "{\"name\":\"BÜRO\",\"version\":0}");
        assertEquals(200, caseChange.statusCode(), caseChange.body());
        assertTrue(caseChange.body().contains("\"version\":1"));
        var duplicate = manager.put(base + "/B%C3%9CRO", "{\"name\":\"KÜCHE\",\"version\":1}");
        assertProblem(duplicate, 409, "CATEGORY_ALREADY_EXISTS");
        assertTrue(duplicate.body().contains("\"field\":\"name\"") && duplicate.body().contains("\"code\":\"NAME_TAKEN\""));
        var renamed = manager.put(base + "/B%C3%9CRO", "{\"name\":\"Arbeitszimmer\",\"version\":1}");
        assertEquals(200, renamed.statusCode(), renamed.body());
        assertTrue(renamed.body().contains("\"name\":\"Arbeitszimmer\"") && renamed.body().contains("\"version\":2"));
        assertProblem(manager.get(path), 404, "CATEGORY_NOT_FOUND");
        assertProblem(manager.put(base + "/Arbeitszimmer", "{\"name\":\"Neu\",\"version\":1}"), 409, "VERSION_CONFLICT");
        assertProblem(manager.get(base + "/missing"), 404, "CATEGORY_NOT_FOUND");
        assertProblem(manager.get(base + "/unknown/extra"), 404, "NOT_FOUND");
        assertEquals("manager", application.categoryRepository().lastActor());
    }

    @Test void categoryPermissionAndForeignClientAreCheckedBeforeBodyOrLookup() {
        var admin = login("security_admin");
        assertProblem(admin.get(base + "/missing"), 403, "FORBIDDEN");
        assertProblem(admin.put(base + "/missing", "not-json"), 403, "FORBIDDEN");
        application.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        var inspector = login("inspector");
        assertProblem(inspector.get(base + "/missing"), 403, "FORBIDDEN");
        assertProblem(inspector.put(base + "/missing", "not-json"), 403, "FORBIDDEN");
        application.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        var manager = login("manager");
        assertProblem(manager.put(base + "/missing", "not-json"), 404, "CLIENT_NOT_FOUND");
    }

    private static void assertEquivalent404(SliceHttpClient client, String path, String missing, String method) {
        HttpResponse<String> foreign = method.equals("GET") ? client.get(path) : client.post(path, "{}");
        HttpResponse<String> absent = method.equals("GET") ? client.get(missing) : client.post(missing, "{}");
        assertEquals(404, foreign.statusCode(), foreign.body());
        assertEquals(foreign.statusCode(), absent.statusCode());
        assertEquals(foreign.headers().firstValue("Content-Type"), absent.headers().firstValue("Content-Type"));
        assertEquals(normalizeRequestId(foreign.body()), normalizeRequestId(absent.body()));
        assertTrue(foreign.body().contains("CLIENT_NOT_FOUND"));
    }

    private static String normalizeRequestId(String body) {
        return body.replaceAll("\"requestId\":\"[0-9a-f]{8}\"", "\"requestId\":\"<normalized>\"");
    }
    private static String quote(String value) { return "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""; }
    private static SliceHttpClient login(String username) {
        SliceHttpClient client = new SliceHttpClient(application.httpPort());
        assertEquals(200, client.login(username).statusCode());
        return client;
    }
    private static void assertProblem(HttpResponse<String> response, int status, String code) {
        assertEquals(status, response.statusCode(), response.body());
        assertTrue(response.body().contains("\"code\":\"" + code + "\""), response.body());
    }
    private record InvalidName(String name, String code) { }
}
