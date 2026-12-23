package de.oopexpert.checkit.adapters.inbound.http.schema;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.schema.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.schema.Importance;
import de.oopexpert.checkit.domain.schema.Level;
import de.oopexpert.checkit.domain.schema.DefaultQuantity;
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
class UnitUnderTestHttpSliceTest {
    private static TestApplication application;
    private static String base;

    @BeforeAll static void startSlice() { application = TestApplication.slice(); }
    @AfterAll static void stopSlice() { application.close(); }

    @BeforeEach void resetState() {
        application.clientRepository().reset();
        application.clientRepository().create("Küche &+%; GmbH", ClientName.lookupKey("Küche &+%; GmbH"), "security_admin");
        base = "/api/clients/K%C3%BCche%20%26%2B%25%3B%20GmbH/units-under-test";
        application.categoryRepository().reset();
        application.categoryRepository().create(1, "Büro", "manager");
        application.fakeClientAccess().reset();
        application.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        application.clientAssignment().setUsernames(List.of("manager", "inspector", "security_admin"));
        application.clientAssignment().setAdministrators(Set.of("security_admin"));
        application.unitUnderTestRepository().reset();
        application.checkElementRepository().reset();
        application.unitUnderTestRepository().setCategoryName(1, "Büro");
    }

    @Test void requiresManagerForBothRoutesAndChecksPermissionBeforeBody() {
        var anonymous = new SliceHttpClient(application.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.get(base).statusCode());
        assertEquals(401, anonymous.post(base, "{}").statusCode());

        var administrator = login("security_admin");
        assertProblem(administrator.get(base), 403, "FORBIDDEN");
        assertProblem(administrator.post(base, "not-json"), 403, "FORBIDDEN");
        var forcedPasswordChange = login("password-change-required-admin");
        assertProblem(forcedPasswordChange.get(base), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(forcedPasswordChange.post(base, "not-json"), 403, "PASSWORD_CHANGE_REQUIRED");

        application.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        var inspector = login("inspector");
        assertProblem(inspector.get(base), 403, "FORBIDDEN");
        assertProblem(inspector.post(base, "not-json"), 403, "FORBIDDEN");

        application.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        var managerOfOtherClient = login("manager");
        String missing = base.replace("K%C3%BCche%20%26%2B%25%3B%20GmbH", "Missing");
        assertEquivalent404(managerOfOtherClient, base, missing, "GET");
        assertEquivalent404(managerOfOtherClient, base, missing, "POST");
        assertProblem(managerOfOtherClient.post(base, "not-json"), 404, "CLIENT_NOT_FOUND");
    }

    @Test void rejectsMissingOrInvalidCsrfWithoutCreatingAnything() {
        var manager = login("manager");
        String validBody = "{\"name\":\"No CSRF\",\"category\":\"Büro\"}";
        assertProblem(manager.postWithoutCsrf(base, validBody), 403, "CSRF_INVALID");
        assertProblem(manager.postWithCsrf(base, validBody, "wrong"), 403, "CSRF_INVALID");
        assertTrue(manager.get(base).body().contains("\"unitsUnderTest\":[]"));
        assertTrue(application.unitUnderTestRepository().findAllByClient(1).isEmpty());
    }

    @Test void validatesNamesAndCategoriesUsingTheProblemContract() {
        var manager = login("manager");
        assertFieldProblem(manager.post(base, "{\"category\":\"Büro\"}"), "name", "NAME_REQUIRED");
        assertFieldProblem(manager.post(base, "{\"name\":\"\",\"category\":\"Büro\"}"), "name", "NAME_REQUIRED");
        assertFieldProblem(manager.post(base, "{\"name\":\"" + "x".repeat(101) + "\",\"category\":\"Büro\"}"),
                "name", "NAME_TOO_LONG");
        assertFieldProblem(manager.post(base, "{\"name\":\"bad/name\",\"category\":\"Büro\"}"),
                "name", "NAME_INVALID");
        assertFieldProblem(manager.post(base, "{\"name\":\"new\",\"category\":\"Büro\"}"),
                "name", "NAME_RESERVED");

        assertFieldProblem(manager.post(base, "{\"name\":\"Raum\"}"), "category", "CATEGORY_REQUIRED");
        assertFieldProblem(manager.post(base, "{\"name\":\"Raum\",\"category\":\"\"}"),
                "category", "CATEGORY_REQUIRED");
        assertFieldProblem(manager.post(base, "{\"name\":\"Raum\",\"category\":\"Unbekannt\"}"),
                "category", "CATEGORY_UNKNOWN");

        application.clientRepository().create("Anderer Mandant", ClientName.lookupKey("Anderer Mandant"), "security_admin");
        application.categoryRepository().create(2, "Fremde Kategorie", "manager");
        assertFieldProblem(manager.post(base,
                "{\"name\":\"Raum\",\"category\":\"Fremde Kategorie\"}"), "category", "CATEGORY_UNKNOWN");
    }

    @Test void createsAndListsSortedClientScopedUnitsWithoutIdentifiers() {
        var manager = login("manager");
        assertEquals(200, manager.get(base).statusCode());
        var created = manager.post(base, "{\"name\":\"Büro 1\",\"category\":\"Büro\"}");
        assertEquals(201, created.statusCode(), created.body());
        String location = created.headers().firstValue("Location").orElseThrow();
        assertTrue(location.startsWith("/api/clients/K%C3%BCche%20%26%2B%25%3B%20GmbH/units-under-test/"), location);
        assertTrue(location.endsWith("/units-under-test/B%C3%BCro%201"), location);
        assertTrue(created.body().contains("\"name\":\"Büro 1\"")
                && created.body().contains("\"category\":\"Büro\"")
                && created.body().contains("\"version\":0"), created.body());
        assertFalse(created.body().contains("\"id\""));

        assertDuplicate(manager.post(base, "{\"name\":\"BÜRO 1\",\"category\":\"Büro\"}"));
        application.categoryRepository().create(1, "Flur", "manager");
        application.unitUnderTestRepository().setCategoryName(2, "Flur");
        assertDuplicate(manager.post(base, "{\"name\":\"Büro 1\",\"category\":\"Flur\"}"));

        application.clientRepository().create("Anderer Mandant", ClientName.lookupKey("Anderer Mandant"), "security_admin");
        application.categoryRepository().create(2, "Büro", "manager");
        application.unitUnderTestRepository().setCategoryName(3, "Büro");
        String otherClient = "/api/clients/Anderer%20Mandant/units-under-test";
        application.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER, 2L, ClientRole.MANAGER));
        assertEquals(201, manager.post(otherClient, "{\"name\":\"Büro 1\",\"category\":\"Büro\"}").statusCode());

        manager.post(base, "{\"name\":\"Ärzte\",\"category\":\"Büro\"}");
        manager.post(base, "{\"name\":\"Zimmer\",\"category\":\"Büro\"}");
        String list = manager.get(base).body();
        assertTrue(list.indexOf("Ärzte") < list.indexOf("Büro 1") && list.indexOf("Büro 1") < list.indexOf("Zimmer"), list);
        assertTrue(list.contains("\"category\":\"Büro\"") && !list.contains("\"id\""), list);
    }

    @Test void findsAndRenamesUnitWithCategoryReadOnlyAndOldAddressNotFound() {
        application.unitUnderTestRepository().create(1, 1, de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("Raum 1"), "manager");
        var manager = login("manager");
        String item = base + "/Raum%201";
        var found = manager.get(item);
        assertEquals(200, found.statusCode(), found.body());
        assertTrue(found.body().contains("\"name\":\"Raum 1\"") && found.body().contains("\"category\":\"Büro\"")
                && found.body().contains("\"version\":0"), found.body());
        assertFalse(found.body().contains("\"id\""), found.body());

        assertProblem(manager.put(item, "{\"name\":\"Raum Eins\",\"version\":0,\"category\":\"Flur\"}"), 422, "VALIDATION_FAILED");
        assertTrue(manager.get(item).body().contains("\"category\":\"Büro\""));
        var renamed = manager.put(item, "{\"name\":\"Raum Eins\",\"version\":0}");
        assertEquals(200, renamed.statusCode(), renamed.body());
        assertTrue(renamed.body().contains("\"name\":\"Raum Eins\"") && renamed.body().contains("\"category\":\"Büro\"")
                && renamed.body().contains("\"version\":1"), renamed.body());
        assertProblem(manager.get(item), 404, "UNIT_UNDER_TEST_NOT_FOUND");
        assertTrue(manager.get(base + "/Raum%20Eins").body().contains("\"category\":\"Büro\""));

        application.unitUnderTestRepository().create(1, 1, de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("Anderer Raum"), "manager");
        assertDuplicate(manager.put(base + "/Raum%20Eins", "{\"name\":\"Anderer Raum\",\"version\":1}"));
        assertEquals(200, manager.put(base + "/Raum%20Eins", "{\"name\":\"RAUM EINS\",\"version\":1}").statusCode());
        application.unitUnderTestRepository().changeBetweenRequests(1, "RAUM EINS");
        assertProblem(manager.put(base + "/RAUM%20EINS", "{\"name\":\"Veraltet\",\"version\":1}"), 409, "VERSION_CONFLICT");
    }

    @Test void singleRoutesRequireManagerAndCheckPermissionBeforeBodyAndLookup() {
        String item = base + "/Raum%201";
        var anonymous = new SliceHttpClient(application.httpPort()); anonymous.session();
        assertEquals(401, anonymous.get(item).statusCode());
        assertEquals(401, anonymous.put(item, "{}").statusCode());

        var administrator = login("security_admin");
        assertProblem(administrator.get(item), 403, "FORBIDDEN");
        assertProblem(administrator.put(item, "not-json"), 403, "FORBIDDEN");
        assertProblem(administrator.get(base + "/missing"), 403, "FORBIDDEN");
        assertProblem(administrator.put(base + "/missing", "not-json"), 403, "FORBIDDEN");
        var forcedPasswordChange = login("password-change-required-admin");
        assertProblem(forcedPasswordChange.get(item), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(forcedPasswordChange.put(item, "not-json"), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(forcedPasswordChange.get(base + "/missing"), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(forcedPasswordChange.put(base + "/missing", "not-json"), 403, "PASSWORD_CHANGE_REQUIRED");

        application.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        var inspector = login("inspector");
        assertProblem(inspector.get(item), 403, "FORBIDDEN");
        assertProblem(inspector.put(item, "not-json"), 403, "FORBIDDEN");
        assertProblem(inspector.get(base + "/missing"), 403, "FORBIDDEN");
        assertProblem(inspector.put(base + "/missing", "not-json"), 403, "FORBIDDEN");

        application.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        var foreignManager = login("manager");
        String missingClient = base.replace("K%C3%BCche%20%26%2B%25%3B%20GmbH", "Missing");
        assertEquivalent404(foreignManager, item, missingClient + "/Raum%201", "GET");
        assertEquivalent404(foreignManager, item, missingClient + "/Raum%201", "PUT");
        assertProblem(foreignManager.put(item, "not-json"), 404, "CLIENT_NOT_FOUND");
    }

    @Test void singleRouteMutationsRequireCsrf() {
        application.unitUnderTestRepository().create(1, 1, de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("Raum 1"), "manager");
        var manager = login("manager");
        String item = base + "/Raum%201";
        assertProblem(manager.putWithoutCsrf(item, "{\"name\":\"Geändert\",\"version\":0}"), 403, "CSRF_INVALID");
        assertProblem(manager.putWithCsrf(item, "{\"name\":\"Geändert\",\"version\":0}", "wrong"), 403, "CSRF_INVALID");
        assertTrue(manager.get(item).body().contains("\"name\":\"Raum 1\""));
    }

    @Test void deleteRequiresManagerBeforeLookupAndDoesNotMutateWhenDenied() {
        var setup = login("manager");
        assertEquals(201, setup.post(base, "{\"name\":\"WC\",\"category\":\"Büro\"}").statusCode());
        String item = base + "/WC";
        application.unitUnderTestRepository().resetCalls();
        var anonymous = new SliceHttpClient(application.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.delete(item).statusCode());
        assertProblem(login("security_admin").delete(item), 403, "FORBIDDEN");
        assertProblem(login("password-change-required-admin").delete(item), 403, "PASSWORD_CHANGE_REQUIRED");
        application.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        assertProblem(login("inspector").delete(item), 403, "FORBIDDEN");
        assertEquals(List.of(), application.unitUnderTestRepository().calls());

        application.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        var foreignManager = login("manager");
        String missingClient = base.replace("K%C3%BCche%20%26%2B%25%3B%20GmbH", "Missing");
        assertEquivalent404(foreignManager, item, missingClient + "/WC", "DELETE");
        assertEquals(List.of(), application.unitUnderTestRepository().calls());
        assertEquals(1, application.unitUnderTestRepository().findAllByClient(1).size());
    }

    @Test void deleteRequiresCsrfAndDeletesUnitAndCheckElementsOnce() {
        var manager = login("manager");
        var unit = application.unitUnderTestRepository().create(1, 1,
                de.oopexpert.checkit.domain.schema.UnitUnderTestName.from("WC"), "manager");
        var assignment = new CategoryTypeAssignment(1, CheckElementTypeName.from("Sauberkeit"), "Stück", Importance.rehydrate(5), Level.rehydrate(5), 0);
        application.checkElementRepository().create(1, unit.id(), assignment, DefaultQuantity.rehydrate(3), "manager");
        application.unitUnderTestRepository().resetCalls();
        String item = base + "/WC";
        assertProblem(manager.deleteWithoutCsrf(item), 403, "CSRF_INVALID");
        assertProblem(manager.deleteWithCsrf(item, "wrong"), 403, "CSRF_INVALID");
        assertEquals(1, application.unitUnderTestRepository().findAllByClient(1).size());
        assertEquals(1, application.checkElementRepository().findAllByUnit(1, unit.id()).size());

        var deleted = manager.delete(item);
        assertEquals(204, deleted.statusCode(), deleted.body());
        assertEquals("", deleted.body());
        assertFalse(deleted.headers().firstValue("Content-Type").orElse("").contains("json"));
        assertEquals(1, application.unitUnderTestRepository().calls().stream()
                .filter(call -> call.equals("deleteWithCheckElements")).count());
        assertProblem(manager.delete(item), 404, "UNIT_UNDER_TEST_NOT_FOUND");
        assertTrue(application.unitUnderTestRepository().findAllByClient(1).isEmpty());
        assertTrue(application.checkElementRepository().findAllByUnit(1, unit.id()).isEmpty());
        assertTrue(manager.get(base).body().contains("\"unitsUnderTest\":[]"));
        assertEquals(201, manager.post(base, "{\"name\":\"wc\",\"category\":\"Büro\"}").statusCode());
    }

    private static void assertEquivalent404(SliceHttpClient client, String path, String missing, String method) {
        HttpResponse<String> foreign = request(client, method, path);
        HttpResponse<String> absent = request(client, method, missing);
        assertProblem(foreign, 404, "CLIENT_NOT_FOUND");
        assertEquals(foreign.statusCode(), absent.statusCode());
        assertEquals(foreign.headers().firstValue("Content-Type"), absent.headers().firstValue("Content-Type"));
        assertEquals(normalizeRequestId(foreign.body()), normalizeRequestId(absent.body()));
    }

    private static HttpResponse<String> request(SliceHttpClient client, String method, String path) {
        return switch (method) {
            case "GET" -> client.get(path);
            case "PUT" -> client.put(path, "not-json");
            case "DELETE" -> client.delete(path);
            default -> client.post(path, "not-json");
        };
    }

    private static String normalizeRequestId(String body) {
        return body.replaceAll("\"requestId\":\"[0-9a-f]{8}\"", "\"requestId\":\"<normalized>\"");
    }

    private static void assertFieldProblem(HttpResponse<String> response, String field, String fieldCode) {
        assertProblem(response, 422, "VALIDATION_FAILED");
        assertTrue(response.headers().firstValue("Content-Type").orElse("").startsWith("application/problem+json"));
        assertTrue(response.body().contains("\"type\":\"about:blank\"")
                && response.body().contains("\"status\":422")
                && response.body().matches("(?s).*\\\"requestId\\\":\\\"[0-9a-f]{8}\\\".*")
                && response.body().contains("\"fieldErrors\":[{\"field\":\"" + field
                        + "\",\"code\":\"" + fieldCode + "\"")
                && response.body().contains("\"code\":\"VALIDATION_FAILED\""), response.body());
    }

    private static void assertDuplicate(HttpResponse<String> response) {
        assertProblem(response, 409, "UNIT_UNDER_TEST_ALREADY_EXISTS");
        assertTrue(response.body().contains("\"field\":\"name\"")
                && response.body().contains("\"code\":\"NAME_TAKEN\""), response.body());
    }

    private static SliceHttpClient login(String username) {
        SliceHttpClient client = new SliceHttpClient(application.httpPort());
        assertEquals(200, client.login(username).statusCode());
        return client;
    }

    private static void assertProblem(HttpResponse<String> response, int status, String code) {
        assertEquals(status, response.statusCode(), response.body());
        assertTrue(response.body().contains("\"code\":\"" + code + "\""), response.body());
    }
}
