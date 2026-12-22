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
class CheckProfileHttpSliceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static TestApplication app;
    private static String base;

    @BeforeAll static void start() { app = TestApplication.slice(); }
    @AfterAll static void stop() { app.close(); }

    @BeforeEach void reset() {
        app.clientRepository().reset();
        app.clientRepository().create("Klinik & Nord", ClientName.lookupKey("Klinik & Nord"), "security_admin");
        base = "/api/clients/Klinik%20%26%20Nord/profiles";
        app.checkProfileRepository().reset();
        app.checkProfileRepository().resetCalls();
        app.profileReleaseRepository().reset();
        app.fakeClientAccess().reset();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        app.clientAssignment().setUsernames(List.of("manager", "inspector", "security_admin"));
        app.clientAssignment().setAdministrators(Set.of("security_admin"));
    }

    @Test void accessIsCheckedBeforeProfileLookupAndForeignClientIsHidden() {
        app.checkProfileRepository().create(1, "Existing", "manager");
        app.checkProfileRepository().resetCalls();
        var anonymous = new SliceHttpClient(app.httpPort());
        assertEquals(401, anonymous.get(base).statusCode());
        var administrator = login("security_admin");
        assertProblem(administrator.get(base), 403, "FORBIDDEN");
        assertProblem(administrator.post(base, "not-json"), 403, "FORBIDDEN");
        assertEquals(List.of(), app.checkProfileRepository().calls());

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        var inspector = login("inspector");
        assertProblem(inspector.get(base), 403, "FORBIDDEN");
        assertProblem(inspector.post(base, "not-json"), 403, "FORBIDDEN");
        assertEquals(List.of(), app.checkProfileRepository().calls());

        var passwordChangeRequired = login("password-change-required-admin");
        assertProblem(passwordChangeRequired.get(base), 403, "PASSWORD_CHANGE_REQUIRED");
        assertProblem(passwordChangeRequired.post(base, "not-json"), 403, "PASSWORD_CHANGE_REQUIRED");
        assertEquals(List.of(), app.checkProfileRepository().calls());

        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        var manager = login("manager");
        assertProblem(manager.get(base), 404, "CLIENT_NOT_FOUND");
        assertProblem(manager.post(base, "not-json"), 404, "CLIENT_NOT_FOUND");
        String missingClient = base.replace("Klinik%20%26%20Nord", "Missing");
        assertProblem(manager.get(missingClient), 404, "CLIENT_NOT_FOUND");
        assertProblem(manager.post(missingClient, "not-json"), 404, "CLIENT_NOT_FOUND");
        assertEquals(List.of(), app.checkProfileRepository().calls());

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        JsonNode existingProfiles = json(login("manager").get(base).body());
        assertEquals(List.of("Existing"), List.of(existingProfiles.path("profiles").get(0).path("name").asText()));
    }

    @Test void membersReadReleasedProfilesAndOutsidersAreRefused() {
        var released = app.checkProfileRepository().create(1, "Standard", "manager");
        app.profileReleaseRepository().setCurrent(1, released.id(),
                new de.oopexpert.checkit.domain.release.ProfileRelease(3, java.time.Instant.parse("2026-12-10T12:00:00Z"), "manager"));
        app.checkProfileRepository().resetCalls();
        String checkable = base.replace("/profiles", "/checkable-profiles");
        assertEquals(401, new SliceHttpClient(app.httpPort()).get(checkable).statusCode());
        assertProblem(login("security_admin").get(checkable), 403, "FORBIDDEN");
        assertProblem(login("password-change-required-admin").get(checkable), 403, "PASSWORD_CHANGE_REQUIRED");
        assertEquals(List.of(), app.checkProfileRepository().calls());

        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.INSPECTOR));
        assertProblem(login("inspector").get(checkable), 404, "CLIENT_NOT_FOUND");
        assertProblem(login("inspector").get(checkable.replace("Klinik%20%26%20Nord", "Missing")), 404, "CLIENT_NOT_FOUND");
        assertEquals(List.of(), app.checkProfileRepository().calls());

        for (ClientRole role : List.of(ClientRole.INSPECTOR, ClientRole.MANAGER)) {
            app.fakeClientAccess().setClientRoles(Map.of(1L, role));
            var response = login(role == ClientRole.MANAGER ? "manager" : "inspector").get(checkable);
            assertEquals(200, response.statusCode(), response.body());
            assertEquals("Standard", json(response.body()).path("profiles").get(0).path("name").asText(), role.name());
        }
    }

    @Test void inspectorListContainsOnlyReleasedProfileFields() {
        var standard = app.checkProfileRepository().create(1, "Standard", "manager");
        var kitchen = app.checkProfileRepository().create(1, "Küche", "manager");
        app.checkProfileRepository().create(1, "Entwurf neu", "manager");
        var released = java.time.Instant.parse("2026-12-10T12:00:00Z");
        app.profileReleaseRepository().setCurrent(1, standard.id(), new de.oopexpert.checkit.domain.release.ProfileRelease(3, released, "manager"));
        app.profileReleaseRepository().setCurrent(1, kitchen.id(), new de.oopexpert.checkit.domain.release.ProfileRelease(1, released, "manager"));
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));

        var response = login("inspector").get(base.replace("/profiles", "/checkable-profiles"));
        assertEquals(200, response.statusCode(), response.body());
        JsonNode body = json(response.body());
        assertEquals(Set.of("profiles"), fieldNames(body));
        assertEquals(2, body.path("profiles").size(), "nur freigegebene Profile");
        assertEquals("Küche", body.path("profiles").get(0).path("name").asText());
        assertEquals("Standard", body.path("profiles").get(1).path("name").asText());
        for (JsonNode profile : body.path("profiles")) {
            assertEquals(Set.of("name", "releaseNumber", "releasedAt"), fieldNames(profile));
        }
        assertEquals(1, body.path("profiles").get(0).path("releaseNumber").asInt());
        assertEquals(3, body.path("profiles").get(1).path("releaseNumber").asInt());
        assertEquals("2026-12-10T12:00:00Z", body.path("profiles").get(1).path("releasedAt").asText());
        assertFalse(response.body().contains("\"id\"") || response.body().contains("Entwurf"), response.body());
    }

    @Test void inspectorStillRefusedOnDetailPreviewAndRelease() {
        app.checkProfileRepository().create(1, "Standard", "manager");
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        app.checkProfileRepository().resetCalls();
        var inspector = login("inspector");
        assertProblem(inspector.get(base), 403, "FORBIDDEN");
        assertProblem(inspector.get(base + "/Standard"), 403, "FORBIDDEN");
        assertProblem(inspector.get(base + "/Standard/required-ratings"), 403, "FORBIDDEN");
        assertProblem(inspector.get(base + "/Standard/release"), 403, "FORBIDDEN");
        assertProblem(inspector.post(base + "/Standard/releases", "{\"changeToken\":\"x\"}"), 403, "FORBIDDEN");
        assertEquals(List.of(), app.checkProfileRepository().calls());
    }

    @Test void createRequiresValidCsrfToken() {
        var manager = login("manager");
        assertProblem(manager.postWithoutCsrf(base, "{\"name\":\"No CSRF\"}"), 403, "CSRF_INVALID");
        assertEquals(List.of(), app.checkProfileRepository().calls());
    }

    @Test void createsValidatesMapsDuplicateAndEncodesLocation() {
        var manager = login("manager");
        for (var invalid : List.of(new Invalid("", "NAME_REQUIRED"), new Invalid("x".repeat(101), "NAME_TOO_LONG"),
                new Invalid("bad/name", "NAME_INVALID"), new Invalid("new", "NAME_RESERVED"))) {
            assertFieldProblem(manager.post(base, "{\"name\":" + quote(invalid.name()) + "}"), 422, "VALIDATION_FAILED", invalid.code());
        }
        var created = manager.post(base, "{\"name\":\" Büro & Küche \"}");
        assertEquals(201, created.statusCode(), created.body());
        assertEquals("/api/clients/Klinik%20%26%20Nord/profiles/B%C3%BCro%20%26%20K%C3%BCche",
                created.headers().firstValue("Location").orElseThrow());
        JsonNode body = json(created.body());
        assertEquals(Set.of("name", "version"), fieldNames(body));
        assertEquals("Büro & Küche", body.path("name").asText());
        assertEquals(0, body.path("version").asLong());
        assertFalse(created.body().contains("\"id\""));

        var duplicate = manager.post(base, "{\"name\":\"BÜRO & KÜCHE\"}");
        assertFieldProblem(duplicate, 409, "PROFILE_ALREADY_EXISTS", "NAME_TAKEN");
        assertEquals("manager", app.checkProfileRepository().lastActor());
    }

    @Test void listsProfilesInGermanOrderAndGetsProfileWithClientName() {
        app.checkProfileRepository().create(1, "Zebra", "manager");
        app.checkProfileRepository().create(1, "Ähre", "manager");
        app.checkProfileRepository().create(1, "Apfel", "manager");
        app.checkProfileRepository().create(1, "Büro & Küche", "manager");
        var manager = login("manager");
        JsonNode list = json(manager.get(base).body());
        assertEquals("Klinik & Nord", list.path("client").path("name").asText());
        assertEquals(List.of("Ähre", "Apfel", "Büro & Küche", "Zebra"), List.of(
                list.path("profiles").get(0).path("name").asText(), list.path("profiles").get(1).path("name").asText(),
                list.path("profiles").get(2).path("name").asText(), list.path("profiles").get(3).path("name").asText()));
        for (JsonNode profile : list.path("profiles")) {
            assertEquals(Set.of("name", "version", "currentReleaseNumber"), fieldNames(profile));
            assertTrue(profile.path("currentReleaseNumber").isNull());
        }
        assertEquals(200, manager.get(base + "/%C3%84hre").statusCode());
        assertFalse(manager.get(base + "/%C3%84hre").body().contains("\"id\""));
        JsonNode detail = json(manager.get(base + "/B%C3%BCro%20%26%20K%C3%BCche").body());
        assertEquals(Set.of("name", "version", "client"), fieldNames(detail));
        assertEquals("Klinik & Nord", detail.path("client").path("name").asText());
        assertProblem(manager.get(base + "/Missing"), 404, "PROFILE_NOT_FOUND");
    }

    @Test void listShowsCurrentReleaseNumberOrNull() {
        var standard = app.checkProfileRepository().create(1, "Standard", "manager");
        app.checkProfileRepository().create(1, "Entwurf", "manager");
        app.profileReleaseRepository().setCurrent(1, standard.id(),
                new de.oopexpert.checkit.domain.release.ProfileRelease(3, java.time.Instant.parse("2026-12-10T12:00:00Z"), "manager"));

        JsonNode list = json(login("manager").get(base).body());
        JsonNode released = list.path("profiles").get(1);
        JsonNode draft = list.path("profiles").get(0);
        assertEquals("Standard", released.path("name").asText());
        assertEquals(3, released.path("currentReleaseNumber").asInt());
        assertTrue(draft.path("currentReleaseNumber").isNull());
    }

    @Test void findsAndRenamesWithAuthorizationValidationVersionAndNotFoundContracts() {
        app.checkProfileRepository().create(1, "Standard", "manager");
        app.checkProfileRepository().create(1, "Küche", "manager");
        var manager = login("manager");
        assertProblem(manager.put(base + "/Standard", "{\"name\":\"Standard Neu\",\"version\":NaN}"),
                422, "VALIDATION_FAILED");
        var get = manager.get(base + "/Standard");
        assertEquals(200, get.statusCode(), get.body());
        assertEquals(Set.of("name", "version", "client"), fieldNames(json(get.body())));
        assertFalse(get.body().contains("\"id\""));

        var renamed = manager.put(base + "/Standard", "{\"name\":\"Standard Neu\",\"version\":0}");
        assertEquals(200, renamed.statusCode(), renamed.body());
        JsonNode response = json(renamed.body());
        assertEquals(Set.of("name", "version"), fieldNames(response));
        assertEquals("Standard Neu", response.path("name").asText());
        assertEquals(1, response.path("version").asLong());
        assertProblem(manager.get(base + "/Standard"), 404, "PROFILE_NOT_FOUND");
        assertEquals(200, manager.get(base + "/Standard%20Neu").statusCode());

        var unchanged = manager.put(base + "/Standard%20Neu", "{\"name\":\"Standard Neu\",\"version\":0}");
        assertEquals(200, unchanged.statusCode(), unchanged.body());
        assertEquals(1, json(unchanged.body()).path("version").asLong());
        assertFieldProblem(manager.put(base + "/Standard%20Neu", "{\"name\":\"KÜCHE\",\"version\":1}"),
                409, "PROFILE_ALREADY_EXISTS", "NAME_TAKEN");
        assertProblem(manager.put(base + "/Standard%20Neu", "{\"name\":\"Neu\",\"version\":0}"), 409, "VERSION_CONFLICT");
        assertFalse(manager.put(base + "/Standard%20Neu", "{\"name\":\"Neu\",\"version\":0}").body().contains("fieldErrors"));
        assertProblem(manager.get(base + "/Missing"), 404, "PROFILE_NOT_FOUND");
        assertProblem(manager.put(base + "/Missing", "{\"name\":\"Neu\",\"version\":0}"), 404, "PROFILE_NOT_FOUND");
        assertProblem(manager.putWithoutCsrf(base + "/Standard%20Neu", "{\"name\":\"Neu\",\"version\":1}"), 403, "CSRF_INVALID");
    }

    @Test void profilePermissionAndForeignClientAreCheckedBeforeBodyOrLookup() {
        app.checkProfileRepository().create(1, "Existing", "manager");
        app.checkProfileRepository().resetCalls();
        var anonymous = new SliceHttpClient(app.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.get(base + "/Existing").statusCode());
        assertEquals(401, anonymous.put(base + "/Existing", "not-json").statusCode());
        var administrator = login("security_admin");
        assertProblem(administrator.get(base + "/Existing"), 403, "FORBIDDEN");
        assertProblem(administrator.put(base + "/Existing", "not-json"), 403, "FORBIDDEN");
        assertEquals(List.of(), app.checkProfileRepository().calls());

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        var inspector = login("inspector");
        assertProblem(inspector.get(base + "/Existing"), 403, "FORBIDDEN");
        assertProblem(inspector.put(base + "/Existing", "not-json"), 403, "FORBIDDEN");
        assertEquals(List.of(), app.checkProfileRepository().calls());

        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        var foreignManager = login("manager");
        assertProblem(foreignManager.get(base + "/Existing"), 404, "CLIENT_NOT_FOUND");
        assertProblem(foreignManager.put(base + "/Existing", "not-json"), 404, "CLIENT_NOT_FOUND");
        assertEquals(List.of(), app.checkProfileRepository().calls());
    }

    @Test void deleteRequiresManagerBeforeAnyEffectsAndCsrf() {
        var profile = app.checkProfileRepository().create(1, "Büro & Küche", "manager");
        app.qualityElementTypeRepository().create(1, profile.id(), "sichtbar sauber", "manager");
        app.qualityElementRepository().matrix(1, profile.id(), new de.oopexpert.checkit.domain.profile.QualityElementMatrix(
                "Büro & Küche", List.of("sichtbar sauber"), List.of(new de.oopexpert.checkit.domain.profile.QualityElementMatrix.Category(
                        "Sanitär", List.of(new de.oopexpert.checkit.domain.profile.QualityElementMatrix.Row(
                                "Sauberkeit", "m²", List.of("sichtbar sauber")))))));
        app.qualityElementRepository().selectCell(1, profile.id(), "Sanitär", "Sauberkeit", "sichtbar sauber", "manager");
        String path = base + "/B%C3%BCro%20%26%20K%C3%BCche";
        app.checkProfileRepository().resetCalls();

        var anonymous = new SliceHttpClient(app.httpPort());
        anonymous.session();
        assertProblem(anonymous.delete(path), 401, "NOT_AUTHENTICATED");
        assertProblem(login("security_admin").delete(path), 403, "FORBIDDEN");
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        assertProblem(login("inspector").delete(path), 403, "FORBIDDEN");
        assertProblem(login("password-change-required-admin").delete(path), 403, "PASSWORD_CHANGE_REQUIRED");
        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        assertProblem(login("manager").delete(path), 404, "CLIENT_NOT_FOUND");
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        var manager = login("manager");
        assertProblem(manager.deleteWithoutCsrf(path), 403, "CSRF_INVALID");
        assertProblem(manager.deleteWithCsrf(path, "wrong-token"), 403, "CSRF_INVALID");
        assertEquals(List.of(), app.checkProfileRepository().calls());
        assertEquals(1, app.qualityElementTypeRepository().findAllByProfile(1, profile.id()).size());
        assertEquals(1, app.qualityElementRepository().countByProfile(1, profile.id()));

        var deleted = manager.delete(path);
        assertEquals(204, deleted.statusCode(), deleted.body());
        assertTrue(deleted.body().isEmpty());
        assertTrue(app.qualityElementTypeRepository().findAllByProfile(1, profile.id()).isEmpty());
        assertEquals(0, app.qualityElementRepository().countByProfile(1, profile.id()));
        var repeatedDelete = manager.delete(path);
        assertEquals(404, repeatedDelete.statusCode(), repeatedDelete.body());
        assertEquals("PROFILE_NOT_FOUND", json(repeatedDelete.body()).path("code").asText());
        assertProblem(manager.delete(base + "/Missing"), 404, "PROFILE_NOT_FOUND");
        assertProblem(manager.delete(base + "/bad%2Fname"), 404, "PROFILE_NOT_FOUND");
        assertTrue(app.checkProfileRepository().calls().contains("deleteWithQualityData"));

        var recreated = manager.post(base, "{\"name\":\"Büro & Küche\"}");
        assertEquals(201, recreated.statusCode(), recreated.body());
        var emptyTypes = json(manager.get(path + "/quality-element-types").body());
        assertEquals(0, emptyTypes.path("qualityElementTypes").size());
    }

    @Test void deleteAlsoAcceptsEncodedUnicodeProfileNames() {
        app.checkProfileRepository().create(1, "Ähre", "manager");
        var response = login("manager").delete(base + "/%C3%84hre");
        assertEquals(204, response.statusCode(), response.body());
        assertTrue(response.body().isEmpty());
    }

    @Test void deleteOfReleasedProfileReturns409() {
        var profile = app.checkProfileRepository().create(1, "Standard", "manager");
        app.qualityElementTypeRepository().create(1, profile.id(), "sichtbar sauber", "manager");
        app.profileReleaseRepository().setCurrent(1, profile.id(),
                new de.oopexpert.checkit.domain.release.ProfileRelease(2,
                        java.time.Instant.parse("2026-12-10T12:00:00Z"), "manager"));
        var manager = login("manager");

        assertProblem(manager.delete(base + "/Standard"), 409, "PROFILE_RELEASED");

        assertTrue(app.checkProfileRepository().findByNameKey(1, "standard").isPresent(), "Pruefprofil bleibt");
        assertEquals(1, app.qualityElementTypeRepository().findAllByProfile(1, profile.id()).size(), "Typen bleiben");
        assertEquals(2, app.profileReleaseRepository().findCurrentNumbers(1).get(profile.id()), "Version bleibt");
        assertEquals(200, manager.get(base + "/Standard").statusCode());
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
        assertTrue(response.body().contains("\"field\":\"name\"")
                && response.body().contains("\"code\":\"" + fieldCode + "\""), response.body());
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
