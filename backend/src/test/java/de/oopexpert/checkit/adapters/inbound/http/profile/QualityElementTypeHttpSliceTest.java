package de.oopexpert.checkit.adapters.inbound.http.profile;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRole;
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
class QualityElementTypeHttpSliceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static TestApplication app;
    private static String base;

    @BeforeAll static void start() { app = TestApplication.slice(); }
    @AfterAll static void stop() { app.close(); }

    @BeforeEach void reset() {
        app.clientRepository().reset();
        app.clientRepository().create("Klinik & Nord", ClientName.lookupKey("Klinik & Nord"), "security_admin");
        app.clientRepository().create("Anderer Mandant", ClientName.lookupKey("Anderer Mandant"), "security_admin");
        base = "/api/clients/Klinik%20%26%20Nord/profiles";
        app.checkProfileRepository().reset();
        app.qualityElementTypeRepository().reset();
        app.checkProfileRepository().create(1, "Prüfprofil A", "manager");
        app.checkProfileRepository().create(1, "Prüfprofil B", "manager");
        app.checkProfileRepository().create(2, "Fremdes Profil", "manager");
        app.checkProfileRepository().resetCalls();
        app.qualityElementTypeRepository().resetCalls();
        app.fakeClientAccess().reset();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        app.clientAssignment().setUsernames(List.of("manager", "inspector", "security_admin"));
        app.clientAssignment().setAdministrators(Set.of("security_admin"));
    }

    @Test
    void requiresManagerHidesForeignClientAndChecksPermissionBeforeBodyAndRequiresCsrf() {
        app.qualityElementTypeRepository().create(1, 1, "Vorhanden", "manager");
        app.checkProfileRepository().resetCalls();
        app.qualityElementTypeRepository().resetCalls();
        String path = path("Prüfprofil A");
        var anonymous = new SliceHttpClient(app.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.get(path).statusCode());
        assertEquals(401, anonymous.post(path, "not-json").statusCode());

        var administrator = login("security_admin");
        assertProblem(administrator.get(path), 403, "FORBIDDEN");
        assertProblem(administrator.post(path, "not-json"), 403, "FORBIDDEN");
        assertProblem(administrator.delete(typePath("Prüfprofil A", "Vorhanden")), 403, "FORBIDDEN");
        var forcedChange = login("password-change-required-admin");
        assertProblem(forcedChange.get(path), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(forcedChange.post(path, "not-json"), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(forcedChange.delete(typePath("Prüfprofil A", "Vorhanden")), 403, "PASSWORD_CHANGE_REQUIRED");

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        var inspector = login("inspector");
        assertProblem(inspector.get(path), 403, "FORBIDDEN");
        assertProblem(inspector.post(path, "not-json"), 403, "FORBIDDEN");
        assertProblem(inspector.delete(typePath("Prüfprofil A", "Vorhanden")), 403, "FORBIDDEN");

        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        var foreignManager = login("manager");
        assertProblem(foreignManager.get(path), 404, "CLIENT_NOT_FOUND");
        assertProblem(foreignManager.post(path, "not-json"), 404, "CLIENT_NOT_FOUND");
        assertProblem(foreignManager.delete(typePath("Prüfprofil A", "Vorhanden")), 404, "CLIENT_NOT_FOUND");
        String absentClientPath = path.replace("Klinik%20%26%20Nord", "Missing");
        assertProblem(foreignManager.get(absentClientPath), 404, "CLIENT_NOT_FOUND");
        assertProblem(foreignManager.post(absentClientPath, "not-json"), 404, "CLIENT_NOT_FOUND");
        assertEquals(List.of(), app.checkProfileRepository().calls());
        assertEquals(List.of(), app.qualityElementTypeRepository().calls());

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        var manager = login("manager");
        app.checkProfileRepository().resetCalls();
        app.qualityElementTypeRepository().resetCalls();
        assertProblem(manager.postWithoutCsrf(path, "{\"name\":\"Kein Token\"}"), 403, "CSRF_INVALID");
        assertProblem(manager.deleteWithoutCsrf(typePath("Prüfprofil A", "Vorhanden")), 403, "CSRF_INVALID");
        assertEquals(List.of(), app.checkProfileRepository().calls());
        assertEquals(List.of(), app.qualityElementTypeRepository().calls());
        assertProblem(manager.get(path("Fehlt")), 404, "PROFILE_NOT_FOUND");
        assertProblem(manager.post(path("Fehlt"), "{\"name\":\"Validiert erst nach Profil\"}"), 404,
                "PROFILE_NOT_FOUND");
        app.checkProfileRepository().resetCalls();
        app.qualityElementTypeRepository().resetCalls();
        assertProblem(manager.post(path("Prüfprofil A"), "not-json"), 422, "VALIDATION_FAILED");
        assertEquals(List.of("findByNameKey"), app.checkProfileRepository().calls(), "Profil wird vor Body gelesen");
        assertEquals(List.of(), app.qualityElementTypeRepository().calls());
    }

    @Test
    void createsValidatesMapsDuplicateAndListsScopedGermanSortedTypes() {
        var manager = login("manager");
        String profileA = path("Prüfprofil A");
        assertEquals(200, manager.get(profileA).statusCode());
        for (var invalid : List.of(new Invalid("", "NAME_REQUIRED"), new Invalid("x".repeat(101), "NAME_TOO_LONG"),
                new Invalid("ungueltig/name", "NAME_INVALID"), new Invalid("ungueltig\\name", "NAME_INVALID"))) {
            assertFieldProblem(manager.post(profileA, "{\"name\":" + quote(invalid.name()) + "}"), 422,
                    "VALIDATION_FAILED", invalid.code());
        }

        var created = manager.post(profileA, "{\"name\":\" Krümelfrei \"}");
        assertEquals(201, created.statusCode(), created.body());
        assertEquals(Set.of("name", "version"), fieldNames(json(created.body())));
        assertEquals("Krümelfrei", json(created.body()).path("name").asText());
        assertEquals(0, json(created.body()).path("version").asLong());
        assertFalse(created.body().contains("\"id\""));

        var duplicate = manager.post(profileA, "{\"name\":\"KRÜMELFREI\"}");
        assertFieldProblem(duplicate, 409, "QUALITY_ELEMENT_TYPE_ALREADY_EXISTS", "NAME_TAKEN");
        assertEquals(201, manager.post(path("Prüfprofil B"), "{\"name\":\"krümelfrei\"}").statusCode());
        app.qualityElementTypeRepository().create(1, 1, "Ähre", "manager");
        app.qualityElementTypeRepository().create(1, 1, "Apfel", "manager");
        app.qualityElementTypeRepository().create(1, 2, "Nur in B", "manager");
        app.qualityElementTypeRepository().create(2, 3, "Nur fremd", "manager");

        JsonNode response = json(manager.get(profileA).body());
        assertEquals(Set.of("profile", "qualityElementTypes"), fieldNames(response));
        assertEquals("Prüfprofil A", response.path("profile").path("name").asText());
        assertEquals(List.of("Ähre", "Apfel", "Krümelfrei"), names(response.path("qualityElementTypes")));
        assertFalse(response.toString().contains("\"id\""));
        assertEquals(List.of("krümelfrei", "Nur in B"),
                names(json(manager.get(path("Prüfprofil B")).body()).path("qualityElementTypes")));
        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        JsonNode foreignList = json(login("manager").get(
                "/api/clients/Anderer%20Mandant/profiles/Fremdes%20Profil/quality-element-types").body());
        assertEquals(List.of("Nur fremd"), names(foreignList.path("qualityElementTypes")));
        assertFalse(foreignList.toString().contains("krümelfrei"));
    }

    @Test
    void findsAndRenamesTypeWithAuthorizationValidationVersionAndNotFoundContracts() {
        app.qualityElementTypeRepository().create(1, 1, "krümelfrei", "manager");
        app.qualityElementTypeRepository().create(1, 1, "sauber", "manager");
        app.qualityElementTypeRepository().create(1, 2, "anders", "manager");
        app.qualityElementTypeRepository().create(2, 3, "fremd", "manager");
        var manager = login("manager");
        String path = typePath("Prüfprofil A", "krümelfrei");
        var found = manager.get(path);
        assertEquals(200, found.statusCode());
        assertEquals(Set.of("name", "version"), fieldNames(json(found.body())));
        assertEquals("krümelfrei", json(found.body()).path("name").asText());

        var renamed = manager.put(path, "{\"name\":\"Krümelfrei\",\"version\":0}");
        assertEquals(200, renamed.statusCode(), renamed.body());
        assertEquals("Krümelfrei", json(renamed.body()).path("name").asText());
        assertEquals(1, json(renamed.body()).path("version").asLong());
        assertProblem(manager.get(typePath("Prüfprofil A", "krümelfrei")), 404, "QUALITY_ELEMENT_TYPE_NOT_FOUND");

        assertFieldProblem(manager.put(typePath("Prüfprofil A", "Krümelfrei"), "{\"name\":\"sauber\",\"version\":1}"),
                409, "QUALITY_ELEMENT_TYPE_ALREADY_EXISTS", "NAME_TAKEN");
        var stale = manager.put(typePath("Prüfprofil A", "Krümelfrei"), "{\"name\":\"Neu\",\"version\":0}");
        assertProblem(stale, 409, "VERSION_CONFLICT");
        assertFalse(json(stale.body()).has("fieldErrors"));
        assertProblem(manager.get(typePath("Prüfprofil B", "Krümelfrei")), 404, "QUALITY_ELEMENT_TYPE_NOT_FOUND");
        assertProblem(manager.get(typePath("Prüfprofil A", "fremd").replace("Klinik%20%26%20Nord", "Anderer%20Mandant")), 404, "CLIENT_NOT_FOUND");
        assertProblem(manager.get(typePath("Prüfprofil A", "missing")), 404, "QUALITY_ELEMENT_TYPE_NOT_FOUND");
        assertProblem(manager.get(path("Fehlt")), 404, "PROFILE_NOT_FOUND");
    }

    @Test
    void typePermissionAndForeignClientAreCheckedBeforeBodyOrLookup() {
        app.qualityElementTypeRepository().create(1, 1, "krümelfrei", "manager");
        app.qualityElementTypeRepository().resetCalls();
        String path = typePath("Prüfprofil A", "krümelfrei");
        var anonymous = new SliceHttpClient(app.httpPort()); anonymous.session();
        assertEquals(401, anonymous.get(path).statusCode());
        assertEquals(401, anonymous.put(path, "not-json").statusCode());
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        var inspector = login("inspector");
        assertProblem(inspector.get(path), 403, "FORBIDDEN");
        assertProblem(inspector.put(path, "not-json"), 403, "FORBIDDEN");
        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        var foreignManager = login("manager");
        assertProblem(foreignManager.get(path), 404, "CLIENT_NOT_FOUND");
        assertProblem(foreignManager.put(path, "not-json"), 404, "CLIENT_NOT_FOUND");
        assertEquals(List.of(), app.qualityElementTypeRepository().calls());
    }

    @Test
    void deletesTypeAfterAuthorizationAndReportsQualityElementConflict() {
        long blocked = app.qualityElementTypeRepository().create(1, 1, "Sauberkeit", "manager").id();
        app.qualityElementTypeRepository().references(blocked, List.of("Sanitär / Sauberkeit", "Flur / Sauberkeit"));
        app.qualityElementTypeRepository().create(1, 1, "Frei", "manager");
        app.qualityElementTypeRepository().create(1, 2, "Anderes Profil", "manager");
        app.qualityElementTypeRepository().create(2, 3, "Fremder Typ", "manager");
        var manager = login("manager");
        String blockedPath = typePath("Prüfprofil A", "Sauberkeit");
        var conflict = manager.delete(blockedPath);
        assertProblem(conflict, 409, "QUALITY_ELEMENT_TYPE_IN_USE");
        JsonNode problem = json(conflict.body());
        assertEquals(2, problem.path("total").asInt());
        assertEquals(List.of("Flur / Sauberkeit", "Sanitär / Sauberkeit"),
                problem.path("references").findValuesAsText("name"));
        assertEquals("QUALITY_ELEMENT", problem.path("references").get(0).path("kind").asText());
        assertFalse(problem.toString().contains("\"id\""));
        assertEquals(204, manager.delete(typePath("Prüfprofil A", "Frei")).statusCode());
        assertProblem(manager.delete(typePath("Prüfprofil A", "Frei")), 404, "QUALITY_ELEMENT_TYPE_NOT_FOUND");
        assertEquals(200, manager.get(typePath("Prüfprofil B", "Anderes Profil")).statusCode());
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        app.checkProfileRepository().resetCalls();
        app.qualityElementTypeRepository().create(1, 1, "Blockiert", "manager");
        app.checkProfileRepository().resetCalls();
        app.qualityElementTypeRepository().resetCalls();
        var inspector = login("inspector");
        var denied = inspector.delete(typePath("Prüfprofil A", "Blockiert"));
        assertProblem(denied, 403, "FORBIDDEN");
        assertFalse(json(denied.body()).has("references"), denied.body());
        assertEquals(List.of(), app.qualityElementTypeRepository().calls(), "Recht vor delete und Namensabfrage");
        assertEquals(List.of(), app.checkProfileRepository().calls(), "Recht vor Profilauflösung");
        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        assertProblem(login("manager").delete(typePath("Prüfprofil A", "Fremder Typ")), 404, "CLIENT_NOT_FOUND");
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        assertProblem(manager.delete(typePath("Fehlt", "Nicht vorhanden")), 404, "PROFILE_NOT_FOUND");
    }

    private static String path(String profile) {
        String encoded = java.net.URLEncoder.encode(profile, java.nio.charset.StandardCharsets.UTF_8).replace("+", "%20");
        return base + "/" + encoded + "/quality-element-types";
    }

    private static String typePath(String profile, String type) { return path(profile) + "/" +
            java.net.URLEncoder.encode(type, java.nio.charset.StandardCharsets.UTF_8).replace("+", "%20"); }

    private static List<String> names(JsonNode values) {
        java.util.ArrayList<String> names = new java.util.ArrayList<>();
        values.forEach(value -> names.add(value.path("name").asText()));
        return names;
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

    private static void assertFieldProblem(HttpResponse<String> response, int status, String code, String fieldCode) {
        assertProblem(response, status, code);
        JsonNode problem = json(response.body());
        assertTrue(problem.path("fieldErrors").isArray(), response.body());
        assertEquals(1, problem.path("fieldErrors").size(), response.body());
        assertEquals("name", problem.path("fieldErrors").get(0).path("field").asText());
        assertEquals(fieldCode, problem.path("fieldErrors").get(0).path("code").asText());
        if (fieldCode.equals("NAME_TOO_LONG")) {
            assertEquals(100, problem.path("fieldErrors").get(0).path("params").path("max").asInt());
        }
    }

    private static JsonNode json(String body) {
        try { return JSON.readTree(body); } catch (Exception failure) { throw new AssertionError(failure); }
    }

    private static Set<String> fieldNames(JsonNode node) {
        java.util.Set<String> names = new java.util.HashSet<>();
        node.fieldNames().forEachRemaining(names::add);
        return names;
    }

    private static String quote(String value) { return "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""; }
    private record Invalid(String name, String code) { }
}
