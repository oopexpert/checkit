package de.oopexpert.checkit.adapters.inbound.http.schema;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.schema.Importance;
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
        assertEquals(401, anonymous.delete(item).statusCode());

        SliceHttpClient administrator = login("security_admin");
        assertProblem(administrator.get(base), 403, "FORBIDDEN");
        assertProblem(administrator.post(base, "not-json"), 403, "FORBIDDEN");
        assertProblem(administrator.put(item, "not-json"), 403, "FORBIDDEN");
        assertProblem(administrator.delete(item), 403, "FORBIDDEN");
        SliceHttpClient forcedChange = login("password-change-required-admin");
        assertProblem(forcedChange.get(base), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(forcedChange.post(base, "not-json"), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(forcedChange.put(item, "not-json"), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(forcedChange.delete(item), 403, "PASSWORD_CHANGE_REQUIRED");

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
    void deniedDeleteDoesNotReadReferencesOrMutateAssignment() {
        SliceHttpClient setupManager = login("manager");
        assertEquals(201, setupManager.post(base,
                "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}").statusCode());
        String item = base + "/Sauberkeit";
        String referencedName = "Erkennbar zugeordnetes Objekt";
        var profile = app.checkProfileRepository().create(1, "Geschuetztes Profil", "manager");
        app.qualityElementTypeRepository().create(1, profile.id(), "sichtbar sauber", "manager");
        app.qualityElementRepository().selectCell(1, profile.id(), "Sanitär", "Sauberkeit", "sichtbar sauber", "manager");
        app.categoryTypeRepository().blockAssignment(1, 1, List.of(referencedName));
        app.categoryTypeRepository().blockAssignmentByProfiles(1, 1, List.of("Geschuetztes Profil"));

        assertDeniedDeleteDoesNotReadReferences(login("security_admin"), item, 1, 1,
                403, "FORBIDDEN", referencedName);
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        assertDeniedDeleteDoesNotReadReferences(login("inspector"), item, 1, 1,
                403, "FORBIDDEN", referencedName);
        assertDeniedDeleteDoesNotReadReferences(login("password-change-required-admin"), item, 1, 1,
                403, "PASSWORD_CHANGE_REQUIRED", referencedName);

        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        assertDeniedDeleteDoesNotReadReferences(login("manager"), item, 1, 1,
                404, "CLIENT_NOT_FOUND", referencedName);
    }

    @Test
    void requiresCsrfForCreateAndChangeAndDoesNotMutate() {
        SliceHttpClient manager = login("manager");
        String create = "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}";
        assertProblem(manager.postWithoutCsrf(base, create), 403, "CSRF_INVALID");
        assertProblem(manager.postWithCsrf(base, create, "wrong"), 403, "CSRF_INVALID");
        assertEquals(201, manager.post(base, create).statusCode());
        String item = base + "/Sauberkeit";
        assertProblem(manager.putWithoutCsrf(item, "{\"importance\":6,\"level\":5,\"version\":0}"), 403, "CSRF_INVALID");
        assertProblem(manager.putWithCsrf(item, "{\"importance\":6,\"level\":5,\"version\":0}", "wrong"), 403, "CSRF_INVALID");
        assertProblem(manager.deleteWithoutCsrf(item), 403, "CSRF_INVALID");
        assertProblem(manager.deleteWithCsrf(item, "wrong"), 403, "CSRF_INVALID");
        assertEquals(5, number(manager.get(base).body(), "checkElementTypes", 0, "importance"));
        assertEquals(1, json(manager.get(base).body()).path("checkElementTypes").size());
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
        for (String value : List.of("2.5", "1e1", "1E+1", "\"5\"", "true", "0", "11", "-1",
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
        assertProblem(manager.put(base + "/Missing", "{\"importance\":6,\"level\":5,\"version\":0}"), 404, "CATEGORY_TYPE_NOT_FOUND");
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
        HttpResponse<String> updated = manager.put(item, "{\"importance\":6,\"level\":5,\"version\":0}");
        assertEquals(200, updated.statusCode(), updated.body());
        assertTrue(updated.body().contains("\"importance\":6") && updated.body().contains("\"version\":1"));
        HttpResponse<String> noOp = manager.put(item, "{\"importance\":6,\"level\":5,\"version\":0}");
        assertEquals(200, noOp.statusCode(), noOp.body());
        assertTrue(noOp.body().contains("\"version\":1"));
        app.categoryTypeRepository().changeBetweenRequests(1, 1, "Sauberkeit");
        assertProblem(manager.put(item, "{\"importance\":7,\"level\":5,\"version\":1}"), 409, "VERSION_CONFLICT");
    }

    @Test
    void levelValidationUsesRealFieldErrorForm() {
        SliceHttpClient manager = login("manager");
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}").statusCode());
        String item = base + "/Sauberkeit";
        assertFieldProblem(manager.put(item, "{\"importance\":6,\"version\":0}"), 422, "level", "LEVEL_REQUIRED");
        assertFieldProblem(manager.put(item, "{\"importance\":6,\"level\":null,\"version\":0}"), 422, "level", "LEVEL_REQUIRED");
        assertFieldProblem(manager.put(item, "{\"level\":2,\"version\":0}"), 422, "importance", "IMPORTANCE_REQUIRED");
        JsonNode missingBoth = json(manager.put(item, "{\"version\":0}").body());
        assertEquals(422, missingBoth.path("status").asInt());
        assertEquals("VALIDATION_FAILED", missingBoth.path("code").asText());
        assertField(missingBoth, 0, "importance", "IMPORTANCE_REQUIRED", null, null);
        assertField(missingBoth, 1, "level", "LEVEL_REQUIRED", null, null);
        for (String value : List.of("0", "11", "-1", "2.5", "1e1", "\"5\"", "true", "999999999999999999999999999999999")) {
            JsonNode problem = json(manager.put(item, "{\"importance\":6,\"level\":" + value + ",\"version\":0}").body());
            assertEquals(422, problem.path("status").asInt(), problem.toString());
            assertField(problem, 0, "level", "LEVEL_OUT_OF_RANGE", 1, 10);
        }
        JsonNode created = json(manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":5,\"level\":11}").body());
        assertField(created, 0, "level", "LEVEL_OUT_OF_RANGE", 1, 10);
        assertEquals(5, number(manager.get(base).body(), "checkElementTypes", 0, "importance"));
        assertEquals(5, number(manager.get(base).body(), "checkElementTypes", 0, "level"), "abgelehnte Eingaben aendern nichts");
    }

    @Test
    void createWithoutLevelGivesFiveAndWithLevelKeepsIt() {
        SliceHttpClient manager = login("manager");
        HttpResponse<String> withoutLevel = manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":7}");
        assertEquals(201, withoutLevel.statusCode(), withoutLevel.body());
        assertEquals(5, json(withoutLevel.body()).path("level").asInt());
        assertEquals(7, json(withoutLevel.body()).path("importance").asInt());
        assertEquals(5, number(manager.get(base).body(), "checkElementTypes", 0, "level"));

        app.categoryTypeRepository().reset();
        HttpResponse<String> withLevel = manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":7,\"level\":3}");
        assertEquals(201, withLevel.statusCode(), withLevel.body());
        assertEquals(3, json(withLevel.body()).path("level").asInt());
        assertEquals(3, number(manager.get(base).body(), "checkElementTypes", 0, "level"));
    }

    @Test
    void levelChangeConflictOnStaleVersion() {
        SliceHttpClient manager = login("manager");
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":7}").statusCode());
        String item = base + "/Sauberkeit";
        HttpResponse<String> changed = manager.put(item, "{\"importance\":7,\"level\":2,\"version\":0}");
        assertEquals(200, changed.statusCode(), changed.body());
        JsonNode body = json(changed.body());
        assertEquals(List.of("importance", "level", "name", "unit", "version"), fields(body).stream().sorted().toList());
        assertEquals(7, body.path("importance").asInt());
        assertEquals(2, body.path("level").asInt());
        assertEquals(1, body.path("version").asInt());
        HttpResponse<String> noOp = manager.put(item, "{\"importance\":7,\"level\":2,\"version\":0}");
        assertEquals(200, noOp.statusCode(), noOp.body());
        assertEquals(1, json(noOp.body()).path("version").asInt(), "keine Aenderung: kein Versionssprung");
        app.categoryTypeRepository().changeBetweenRequests(1, 1, "Sauberkeit");
        assertProblem(manager.put(item, "{\"importance\":7,\"level\":3,\"version\":1}"), 409, "VERSION_CONFLICT");
        assertEquals(2, number(manager.get(base).body(), "checkElementTypes", 0, "level"), "der Konflikt aendert nichts");
    }

    @Test
    void levelOfRemovedAssignmentReturns404() {
        SliceHttpClient manager = login("manager");
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}").statusCode());
        String item = base + "/Sauberkeit";
        assertEquals(204, manager.delete(item).statusCode());
        assertProblem(manager.put(item, "{\"importance\":5,\"level\":2,\"version\":0}"), 404, "CATEGORY_TYPE_NOT_FOUND");
        assertProblem(manager.put(base.replace("Sanit%C3%A4r", "Missing") + "/Sauberkeit",
                "{\"importance\":5,\"level\":2,\"version\":0}"), 404, "CATEGORY_NOT_FOUND");
    }

    @Test
    void levelRoutesRequireManagerAndCsrf() {
        SliceHttpClient manager = login("manager");
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}").statusCode());
        String item = base + "/Sauberkeit";
        String change = "{\"importance\":5,\"level\":2,\"version\":0}";
        assertProblem(manager.putWithoutCsrf(item, change), 403, "CSRF_INVALID");
        assertProblem(manager.putWithCsrf(item, change, "wrong"), 403, "CSRF_INVALID");
        assertProblem(login("security_admin").put(item, change), 403, "FORBIDDEN");
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        assertProblem(login("inspector").put(item, change), 403, "FORBIDDEN");
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        assertEquals(5, number(manager.get(base).body(), "checkElementTypes", 0, "level"), "abgelehnte Aufrufe aendern nichts");
        assertEquals(200, manager.put(item, change).statusCode(), "Gegenprobe: der Manager darf");
    }

    @Test
    void removesAndReportsNotFoundAndBlockWithNamesAndLimit() {
        SliceHttpClient manager = login("manager");
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}").statusCode());
        String item = base + "/Sauberkeit";
        HttpResponse<String> removed = manager.delete(item);
        assertEquals(204, removed.statusCode());
        assertEquals("", removed.body());
        assertProblem(manager.delete(item), 404, "CATEGORY_TYPE_NOT_FOUND");
        assertProblem(manager.delete(base.replace("Sanit%C3%A4r", "Missing") + "/Sauberkeit"), 404, "CATEGORY_NOT_FOUND");

        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}").statusCode());
        List<String> names = List.of("Zulu", "Ähre", "aBC", "Abc", "Öl", "Apfel", "Müller", "Beta", "Aal", "Zebra", "Ärger", "Gamma");
        app.categoryTypeRepository().blockAssignment(1, 2, names);
        JsonNode conflict = json(manager.delete(item).body());
        assertEquals(409, conflict.path("status").asInt());
        assertEquals("CATEGORY_TYPE_IN_USE", conflict.path("code").asText());
        assertEquals(12, conflict.path("total").asInt());
        assertEquals(10, conflict.path("references").size());
        assertEquals(List.of("Aal", "aBC", "Abc", "Ähre", "Apfel", "Ärger", "Beta", "Gamma", "Müller", "Öl"),
                java.util.stream.StreamSupport.stream(conflict.path("references").spliterator(), false)
                        .map(reference -> reference.path("name").asText()).toList());
        assertTrue(java.util.stream.StreamSupport.stream(conflict.path("references").spliterator(), false)
                .allMatch(reference -> reference.path("kind").asText().equals("UNIT_UNDER_TEST")));
        assertFalse(conflict.has("totals"));
        assertFalse(conflict.toString().contains("\"id\""));
        assertEquals(1, json(manager.get(base).body()).path("checkElementTypes").size());
    }

    @Test
    void removalOfAssignmentWithOnlyAutomaticCheckElementsSucceeds() {
        SliceHttpClient manager = login("manager");
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}").statusCode());
        app.categoryTypeRepository().addAutoCreatedCheckElements(1, 1, List.of("WC", "Flur"));

        HttpResponse<String> removed = manager.delete(base + "/Sauberkeit");

        assertEquals(204, removed.statusCode());
        assertTrue(app.categoryTypeRepository().autoCreatedCheckElements(1, 1).isEmpty(),
                "automatisch angelegte Standardmengen verschwinden mit der Zuordnung");
    }

    @Test
    void removalBlockedByManualCheckElementNamesOnlyManualUnitsAndKeepsAutomaticOnes() {
        SliceHttpClient manager = login("manager");
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}").statusCode());
        app.categoryTypeRepository().addAutoCreatedCheckElements(1, 1, List.of("WC", "Flur"));
        app.categoryTypeRepository().blockAssignment(1, 1, List.of("Dusche"));

        JsonNode conflict = json(manager.delete(base + "/Sauberkeit").body());

        assertEquals(409, conflict.path("status").asInt());
        assertEquals("CATEGORY_TYPE_IN_USE", conflict.path("code").asText());
        assertEquals(1, conflict.path("total").asInt());
        assertEquals(1, conflict.path("references").size());
        assertEquals("UNIT_UNDER_TEST", conflict.path("references").get(0).path("kind").asText());
        assertEquals("Dusche", conflict.path("references").get(0).path("name").asText(), "nur das von Hand gepflegte Pruefobjekt");
        assertEquals(List.of("WC", "Flur"), app.categoryTypeRepository().autoCreatedCheckElements(1, 1),
                "bei einem Konflikt geht keine automatische Standardmenge verloren");

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        SliceHttpClient inspector = login("inspector");
        assertProblem(inspector.delete(base + "/Sauberkeit"), 403, "FORBIDDEN");
        assertEquals(List.of("WC", "Flur"), app.categoryTypeRepository().autoCreatedCheckElements(1, 1));
    }
    @Test
    void blockedRemovalByProfileReturnsProfileReferenceWithoutTotals() {
        SliceHttpClient manager = login("manager");
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}").statusCode());
        var profile = app.checkProfileRepository().create(1, "Standard 2", "manager");
        app.qualityElementTypeRepository().create(1, profile.id(), "sichtbar sauber", "manager");
        app.qualityElementRepository().selectCell(1, profile.id(), "Sanitär", "Sauberkeit", "sichtbar sauber", "manager");
        app.categoryTypeRepository().blockAssignmentByProfiles(1, 1, List.of(profile.name().value()));
        app.categoryTypeRepository().resetCalls();

        JsonNode conflict = json(manager.delete(base + "/Sauberkeit").body());

        assertEquals(Set.of("type", "status", "code", "references", "total", "requestId"), fields(conflict));
        assertEquals("CATEGORY_TYPE_IN_USE", conflict.path("code").asText());
        assertEquals(1, conflict.path("total").asInt());
        assertEquals("PROFILE", conflict.path("references").get(0).path("kind").asText());
        assertEquals("Standard 2", conflict.path("references").get(0).path("name").asText());
        assertFalse(conflict.toString().contains("\"id\""));
        assertFalse(conflict.has("totals"));
        assertEquals(List.of("findByTypeNameKey", "delete", "findUnitNamesUsing", "findProfileNamesUsing"),
                app.categoryTypeRepository().calls());
    }

    @Test
    void reportsUnitsAndProfilesInOneConflictResponse() {
        SliceHttpClient manager = login("manager");
        assertEquals(201, manager.post(base, "{\"checkElementType\":\"Sauberkeit\",\"importance\":5}").statusCode());
        var profile = app.checkProfileRepository().create(1, "Mixed Profile", "manager");
        app.qualityElementTypeRepository().create(1, profile.id(), "sichtbar sauber", "manager");
        app.qualityElementRepository().selectCell(1, profile.id(), "Sanitär", "Sauberkeit", "sichtbar sauber", "manager");
        app.categoryTypeRepository().blockAssignment(1, 1, List.of("WC"));
        app.categoryTypeRepository().blockAssignmentByProfiles(1, 1, List.of(profile.name().value()));
        app.categoryTypeRepository().resetCalls();

        JsonNode problem = json(manager.delete(base + "/Sauberkeit").body());

        assertEquals(Set.of("type", "status", "code", "references", "total", "totals", "requestId"), fields(problem));
        assertEquals(2, problem.path("total").asInt());
        assertEquals(1, problem.path("totals").path("UNIT_UNDER_TEST").asInt());
        assertEquals(1, problem.path("totals").path("PROFILE").asInt());
        assertEquals("UNIT_UNDER_TEST", problem.path("references").get(0).path("kind").asText());
        assertEquals("PROFILE", problem.path("references").get(1).path("kind").asText());
        assertEquals("WC", problem.path("references").get(0).path("name").asText());
        assertEquals("Mixed Profile", problem.path("references").get(1).path("name").asText());
    }

    private static HttpResponse<String> request(SliceHttpClient client, String method, String path) {
        return switch (method) {
            case "GET" -> client.get(path);
            case "POST" -> client.post(path, "not-json");
            case "PUT" -> client.put(path + "/Sauberkeit", "not-json");
            default -> client.delete(path + "/Sauberkeit");
        };
    }

    private static void assertEquivalentClientNotFound(HttpResponse<String> foreign, HttpResponse<String> missing) {
        assertProblem(foreign, 404, "CLIENT_NOT_FOUND");
        assertEquals(missing.statusCode(), foreign.statusCode());
        assertEquals(missing.headers().firstValue("Content-Type"), foreign.headers().firstValue("Content-Type"));
        assertEquals(normalizeRequestId(missing.body()), normalizeRequestId(foreign.body()));
    }

    private static void assertDeniedDeleteDoesNotReadReferences(SliceHttpClient client, String item, long clientId,
            long categoryId, int status, String code, String referencedName) {
        var assignmentBefore = app.categoryTypeRepository().findByTypeNameKey(clientId, categoryId, "sauberkeit").orElseThrow();
        app.categoryTypeRepository().resetCalls();

        HttpResponse<String> response = client.delete(item);

        assertProblem(response, status, code);
        assertFalse(json(response.body()).has("references"), response.body());
        assertFalse(response.body().contains(referencedName), response.body());
        assertFalse(app.categoryTypeRepository().calls().contains("delete"));
        assertFalse(app.categoryTypeRepository().calls().contains("findUnitNamesUsing"));
        assertFalse(app.categoryTypeRepository().calls().contains("findProfileNamesUsing"));
        var assignmentAfter = app.categoryTypeRepository().findByTypeNameKey(clientId, categoryId, "sauberkeit").orElseThrow();
        assertEquals(assignmentBefore, assignmentAfter);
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

    private static Set<String> fields(JsonNode node) {
        Set<String> fields = new java.util.HashSet<>();
        node.fieldNames().forEachRemaining(fields::add);
        return fields;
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
