package de.oopexpert.checkit.adapters.inbound.http.profile;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.profile.QualityElementMatrix;
import de.oopexpert.checkit.support.SliceHttpClient;
import de.oopexpert.checkit.support.TestApplication;
import java.net.http.HttpResponse;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("server")
class QualityElementHttpSliceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static TestApplication app;
    private String matrixPath;
    private String cellPath;

    @BeforeAll static void start() { app = TestApplication.slice(); }
    @AfterAll static void stop() { app.close(); }

    @BeforeEach void reset() {
        app.clientRepository().reset();
        app.clientRepository().create("Klinik & Nord", ClientName.lookupKey("Klinik & Nord"), "security_admin");
        app.clientRepository().create("Anderer Mandant", ClientName.lookupKey("Anderer Mandant"), "security_admin");
        app.checkProfileRepository().reset();
        app.checkProfileRepository().create(1, "Prüfprofil A", "manager");
        app.checkProfileRepository().create(2, "Fremdes Profil", "manager");
        app.qualityElementTypeRepository().reset();
        app.qualityElementRepository().reset();
        app.qualityElementRepository().matrix(1, 1, matrix("Prüfprofil A", List.of("Krümelfrei", "Geruchsfrei"), true));
        app.qualityElementRepository().matrix(2, 2, matrix("Fremdes Profil", List.of("Fremd"), false));
        app.fakeClientAccess().reset();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        app.clientAssignment().setUsernames(List.of("manager", "inspector", "security_admin"));
        app.clientAssignment().setAdministrators(Set.of("security_admin"));
        matrixPath = "/api/clients/Klinik%20%26%20Nord/profiles/Pr%C3%BCfprofil%20A/quality-elements";
        cellPath = matrixPath + "/Sanit%C3%A4r/Sauberkeit/Kr%C3%BCmelfrei";
    }

    @Test
    void requiresManagerHidesForeignClientAndChecksPermissionBeforeBodyOrLookup() {
        // A pre-existing cell makes a forbidden write a meaningful no-side-effect check.
        app.qualityElementRepository().selectCell(1, 1, "Sanitär", "Sauberkeit", "Krümelfrei", "manager");
        app.checkProfileRepository().resetCalls();
        app.qualityElementRepository().resetCalls();
        var anonymous = new SliceHttpClient(app.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.get(matrixPath).statusCode());
        assertEquals(401, anonymous.post(matrixPath, "not-json").statusCode());
        assertEquals(401, anonymous.delete(cellPath).statusCode());

        var administrator = login("security_admin");
        assertProblem(administrator.get(matrixPath), 403, "FORBIDDEN");
        assertProblem(administrator.post(matrixPath, "not-json"), 403, "FORBIDDEN");
        assertProblem(administrator.delete(cellPath), 403, "FORBIDDEN");
        var forcedChange = login("password-change-required-admin");
        assertProblem(forcedChange.get(matrixPath), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(forcedChange.post(matrixPath, "not-json"), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(forcedChange.delete(cellPath), 403, "PASSWORD_CHANGE_REQUIRED");
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        var inspector = login("inspector");
        assertProblem(inspector.get(matrixPath), 403, "FORBIDDEN");
        assertProblem(inspector.post(matrixPath, "not-json"), 403, "FORBIDDEN");
        assertProblem(inspector.delete(cellPath), 403, "FORBIDDEN");
        assertEquals(List.of(), app.checkProfileRepository().calls());
        assertEquals(List.of(), app.qualityElementRepository().calls());
        assertEquals(1, app.qualityElementRepository().countByProfile(1, 1), "verweigertes Schreiben laesst bestehende Zelle bestehen");
        app.qualityElementRepository().resetCalls();

        // The manager of client 1 must not learn whether client 2 or its profile exists.
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        var foreignManager = login("manager");
        String foreignPath = matrixPath.replace("Klinik%20%26%20Nord", "Anderer%20Mandant")
                .replace("Pr%C3%BCfprofil%20A", "Fremdes%20Profil");
        assertProblem(foreignManager.get(foreignPath), 404, "CLIENT_NOT_FOUND");
        assertProblem(foreignManager.post(foreignPath, "not-json"), 404, "CLIENT_NOT_FOUND");
        assertProblem(foreignManager.delete(foreignPath + "/Sanit%C3%A4r/Sauberkeit/Kr%C3%BCmelfrei"),
                404, "CLIENT_NOT_FOUND");
        assertEquals(List.of(), app.checkProfileRepository().calls());
        assertEquals(List.of(), app.qualityElementRepository().calls());
        assertEquals(1, app.qualityElementRepository().countByProfile(1, 1), "fremde Mandantsicht kann Zelle nicht aendern");
        app.qualityElementRepository().resetCalls();

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        var manager = login("manager");
        app.checkProfileRepository().resetCalls();
        app.qualityElementRepository().resetCalls();
        assertProblem(manager.post(matrixPath.replace("Pr%C3%BCfprofil%20A", "Fehlt"), "not-json"),
                404, "PROFILE_NOT_FOUND");
        assertEquals(List.of("findByNameKey"), app.checkProfileRepository().calls());
        assertEquals(List.of(), app.qualityElementRepository().calls());

        app.checkProfileRepository().resetCalls();
        app.qualityElementRepository().resetCalls();
        assertProblem(manager.postWithoutCsrf(matrixPath, "{}"), 403, "CSRF_INVALID");
        assertProblem(manager.deleteWithoutCsrf(cellPath), 403, "CSRF_INVALID");
        assertEquals(List.of(), app.checkProfileRepository().calls());
        assertEquals(List.of(), app.qualityElementRepository().calls());

        app.checkProfileRepository().resetCalls();
        app.qualityElementRepository().resetCalls();
        assertProblem(manager.delete(matrixPath.replace("Pr%C3%BCfprofil%20A", "Fehlt") + "/Sanit%C3%A4r/Sauberkeit/Kr%C3%BCmelfrei"),
                404, "PROFILE_NOT_FOUND");
        assertEquals(List.of("findByNameKey"), app.checkProfileRepository().calls());
        assertEquals(List.of(), app.qualityElementRepository().calls());
    }

    @Test
    void returnsMatrixAndSetDeleteErrorContracts() {
        var manager = login("manager");
        JsonNode response = json(manager.get(matrixPath).body());
        assertEquals(Set.of("profile", "qualityElementTypes", "categories"), fields(response));
        assertEquals("Prüfprofil A", response.path("profile").path("name").asText());
        assertEquals(List.of("Geruchsfrei", "Krümelfrei"), strings(response.path("qualityElementTypes")));
        assertEquals(Set.of("name", "rows"), fields(response.path("categories").get(0)));
        assertEquals(Set.of("checkElementType", "unit", "selected"), fields(response.path("categories").get(0).path("rows").get(0)));
        assertFalse(response.toString().contains("\"id\""));

        var created = manager.post(matrixPath, "{\"category\":\"Sanitär\",\"checkElementType\":\"Sauberkeit\",\"qualityElementType\":\"Krümelfrei\"}");
        assertEquals(201, created.statusCode(), created.body());
        JsonNode element = json(created.body());
        assertEquals(Set.of("category", "checkElementType", "qualityElementType", "createdAt", "createdBy"), fields(element));
        assertEquals("manager", element.path("createdBy").asText());
        assertNotNull(OffsetDateTime.parse(element.path("createdAt").asText()));
        assertFalse(created.body().contains("\"id\""));
        JsonNode updatedMatrix = json(manager.get(matrixPath).body());
        assertEquals(List.of("Krümelfrei"), strings(updatedMatrix.path("categories").get(0)
                .path("rows").get(0).path("selected")));
        assertProblem(manager.post(matrixPath, "{\"category\":\"Sanitär\",\"checkElementType\":\"Sauberkeit\",\"qualityElementType\":\"Krümelfrei\"}"),
                409, "QUALITY_ELEMENT_ALREADY_EXISTS");
        assertProblem(manager.post(matrixPath, "{\"category\":\"Fremd\",\"checkElementType\":\"Sauberkeit\",\"qualityElementType\":\"Krümelfrei\"}"),
                422, "VALIDATION_FAILED", "CATEGORY_TYPE_UNKNOWN", "checkElementType");
        assertProblem(manager.post(matrixPath, "{\"category\":\"Sanitär\",\"checkElementType\":\"Sauberkeit\",\"qualityElementType\":\"Fremd\"}"),
                422, "VALIDATION_FAILED", "QUALITY_ELEMENT_TYPE_UNKNOWN", "qualityElementType");
        app.checkProfileRepository().resetCalls();
        app.qualityElementRepository().resetCalls();
        assertProblem(manager.post(matrixPath, "{}"), 422, "VALIDATION_FAILED", "NAME_REQUIRED", "name");
        assertEquals(List.of("findByNameKey"), app.checkProfileRepository().calls());
        assertEquals(List.of(), app.qualityElementRepository().calls());

        assertEquals(204, manager.delete(cellPath).statusCode());
        assertProblem(manager.delete(cellPath), 404, "QUALITY_ELEMENT_NOT_FOUND");
        assertProblem(manager.delete(matrixPath + "/Sanit%C3%A4r/Sauberkeit/" + "x".repeat(101)),
                404, "QUALITY_ELEMENT_NOT_FOUND");
        String absentProfile = matrixPath.replace("Pr%C3%BCfprofil%20A", "Fehlt");
        assertProblem(manager.get(absentProfile), 404, "PROFILE_NOT_FOUND");
        assertProblem(manager.post(absentProfile, "{}"), 404, "PROFILE_NOT_FOUND");
        assertProblem(manager.delete(absentProfile + "/Sanit%C3%A4r/Sauberkeit/Kr%C3%BCmelfrei"), 404, "PROFILE_NOT_FOUND");
    }

    private static QualityElementMatrix matrix(String profile, List<String> types, boolean assigned) {
        return new QualityElementMatrix(profile, types, List.of(new QualityElementMatrix.Category("Sanitär",
                assigned ? List.of(new QualityElementMatrix.Row("Sauberkeit", "Stück", List.of())) : List.of())));
    }

    private static SliceHttpClient login(String username) {
        SliceHttpClient client = new SliceHttpClient(app.httpPort());
        assertEquals(200, client.login(username).statusCode());
        return client;
    }

    private static void assertProblem(HttpResponse<String> response, int status, String code) {
        assertEquals(status, response.statusCode(), response.body());
        JsonNode problem = json(response.body());
        assertEquals(code, problem.path("code").asText(), response.body());
        assertEquals(status, problem.path("status").asInt(), response.body());
        assertEquals(Set.of("type", "status", "code", "requestId"), fields(problem), response.body());
    }

    private static void assertProblem(HttpResponse<String> response, int status, String code, String fieldCode, String field) {
        assertEquals(status, response.statusCode(), response.body());
        JsonNode problem = json(response.body());
        assertEquals(code, problem.path("code").asText(), response.body());
        assertEquals(status, problem.path("status").asInt(), response.body());
        assertEquals(Set.of("type", "status", "code", "fieldErrors", "requestId"), fields(problem), response.body());
        assertEquals(1, problem.path("fieldErrors").size(), response.body());
        assertEquals(field, problem.path("fieldErrors").get(0).path("field").asText());
        assertEquals(fieldCode, problem.path("fieldErrors").get(0).path("code").asText());
        assertEquals(Set.of("field", "code", "params"), fields(problem.path("fieldErrors").get(0)));
    }

    private static JsonNode json(String body) {
        try { return JSON.readTree(body); } catch (Exception failure) { throw new AssertionError(failure); }
    }
    private static Set<String> fields(JsonNode node) {
        java.util.Set<String> result = new java.util.HashSet<>();
        node.fieldNames().forEachRemaining(result::add);
        return result;
    }
    private static List<String> strings(JsonNode node) {
        java.util.ArrayList<String> result = new java.util.ArrayList<>();
        node.forEach(value -> result.add(value.asText()));
        return result;
    }
}
