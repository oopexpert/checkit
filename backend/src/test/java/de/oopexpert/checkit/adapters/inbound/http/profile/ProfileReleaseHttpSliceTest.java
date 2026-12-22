package de.oopexpert.checkit.adapters.inbound.http.profile;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.release.ProfileRelease;
import de.oopexpert.checkit.domain.release.ChangeToken;
import de.oopexpert.checkit.domain.release.ReleaseConflictException;
import de.oopexpert.checkit.support.SliceHttpClient;
import de.oopexpert.checkit.support.TestApplication;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("server")
class ProfileReleaseHttpSliceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static TestApplication app;
    private static final String BASE = "/api/clients/Klinik%20%26%20Nord/profiles";
    private static String profilePath;

    @BeforeAll static void start() { app = TestApplication.slice(); }
    @AfterAll static void stop() { app.close(); }

    @BeforeEach void reset() {
        app.clientRepository().reset();
        app.clientRepository().create("Klinik & Nord", ClientName.lookupKey("Klinik & Nord"), "security_admin");
        app.checkProfileRepository().reset();
        app.profileReleaseRepository().reset();
        app.fakeClientAccess().reset();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        app.clientAssignment().setUsernames(List.of("manager", "inspector", "security_admin"));
        app.clientAssignment().setAdministrators(Set.of("security_admin"));
        profilePath = BASE + "/B%C3%BCro%20%26%20K%C3%BCche";
        app.checkProfileRepository().create(1, "Büro & Küche", "manager");
        app.checkProfileRepository().resetCalls();
    }

    @Test void releaseRoutesRequireManagerBeforeEffectsAndCsrf() {
        var anonymous = new SliceHttpClient(app.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.get(profilePath + "/release").statusCode());
        assertEquals(401, anonymous.post(profilePath + "/releases", "{}").statusCode());

        assertProblem(login("security_admin").get(profilePath + "/release"), 403, "FORBIDDEN");
        assertProblem(login("security_admin").post(profilePath + "/releases", "{}"), 403, "FORBIDDEN");
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        assertProblem(login("inspector").get(profilePath + "/release"), 403, "FORBIDDEN");
        assertProblem(login("inspector").post(profilePath + "/releases", "{}"), 403, "FORBIDDEN");
        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        var foreign = login("manager");
        assertProblem(foreign.get(profilePath + "/release"), 404, "CLIENT_NOT_FOUND");
        assertProblem(foreign.post(profilePath + "/releases", "{}"), 404, "CLIENT_NOT_FOUND");
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        assertProblem(login("manager").postWithoutCsrf(profilePath + "/releases", "{\"changeToken\":\"token\"}"), 403, "CSRF_INVALID");
        assertEquals(List.of(), app.profileReleaseRepository().calls());
        assertEquals(List.of(), app.checkProfileRepository().calls());
    }

    @Test void currentAndReleaseReturnOnlyBusinessFieldsAndEncodeUnicodePath() {
        var manager = login("manager");
        JsonNode absent = json(manager.get(profilePath + "/release").body());
        assertEquals(Set.of("currentRelease", "schemaChanged", "profileChanged", "changeToken"), fields(absent));
        assertTrue(absent.path("currentRelease").isNull());
        assertTrue(absent.path("schemaChanged").asBoolean());
        assertTrue(absent.path("profileChanged").asBoolean());
        String initialToken = absent.path("changeToken").asText();
        assertEquals(64, initialToken.length());

        var response = manager.post(profilePath + "/releases", tokenBody(initialToken));
        assertEquals(201, response.statusCode(), response.body());
        assertFalse(response.headers().firstValue("Location").isPresent());
        JsonNode released = json(response.body());
        assertEquals(Set.of("releaseNumber", "releasedAt", "releasedBy"), fields(released));
        assertEquals(1, released.path("releaseNumber").asInt());
        assertEquals("manager", released.path("releasedBy").asText());
        assertTrue(released.path("releasedAt").asText().startsWith("2026-12-10T12:00:00"));
        assertFalse(response.body().contains("\"id\""));

        JsonNode current = json(manager.get(profilePath + "/release").body()).path("currentRelease");
        assertEquals(fields(released), fields(current));
        assertEquals(1, current.path("releaseNumber").asInt());
        JsonNode unchanged = json(manager.get(profilePath + "/release").body());
        assertFalse(unchanged.path("schemaChanged").asBoolean());
        assertFalse(unchanged.path("profileChanged").asBoolean());
        assertTrue(unchanged.path("changeToken").isNull());
        assertFalse(manager.get(profilePath.replace("B%C3%BCro%20%26%20K%C3%BCche", "%C3%84hre") + "/release")
                .body().contains("\"id\""));
    }

    @Test void missingProfileAndReleaseConflictsUseStableProblemCodes() {
        var manager = login("manager");
        assertProblem(manager.get(BASE + "/Missing/release"), 404, "PROFILE_NOT_FOUND");
        assertProblem(manager.post(BASE + "/Missing/releases", "{}"), 404, "PROFILE_NOT_FOUND");
        assertProblem(manager.post(BASE + "/Missing/releases", "not-json"), 404, "PROFILE_NOT_FOUND");

        String token = json(manager.get(profilePath + "/release").body()).path("changeToken").asText();
        assertEquals(201, manager.post(profilePath + "/releases", tokenBody(token)).statusCode());
        assertProblem(manager.post(profilePath + "/releases", tokenBody(token)), 409, "NOTHING_TO_RELEASE");
        app.profileReleaseRepository().failFreezeWith(new ReleaseConflictException());
        app.profileReleaseRepository().setDraft(1, 1, "schema-changed", "profile", "Profile 1");
        String changedToken = json(manager.get(profilePath + "/release").body()).path("changeToken").asText();
        assertProblem(manager.post(profilePath + "/releases", tokenBody(changedToken)), 409, "RELEASE_CONFLICT");
        assertEquals(1, app.profileReleaseRepository().findCurrentNumbers(1).size());
    }

    @Test void missingChangeTokenReturns422() {
        var response = login("manager").post(profilePath + "/releases", "{}");
        assertEquals(422, response.statusCode());
        JsonNode problem = json(response.body());
        assertEquals("VALIDATION_FAILED", problem.path("code").asText());
        assertEquals("changeToken", problem.path("fieldErrors").get(0).path("field").asText());
        assertEquals("CHANGE_TOKEN_REQUIRED", problem.path("fieldErrors").get(0).path("code").asText());
        assertTrue(app.profileReleaseRepository().findCurrentNumbers(1).isEmpty());
    }

    @Test void releaseWithoutChangeIsRefused() {
        var manager = login("manager");
        String token = json(manager.get(profilePath + "/release").body()).path("changeToken").asText();
        assertEquals(201, manager.post(profilePath + "/releases", tokenBody(token)).statusCode());
        assertProblem(manager.post(profilePath + "/releases", tokenBody(token)), 409, "NOTHING_TO_RELEASE");
        assertEquals(1, app.profileReleaseRepository().findCurrentNumbers(1).get(1L), "keine zweite Version");
    }

    @Test void staleTokenReturnsDraftChangedWithoutEffect() {
        var manager = login("manager");
        String token = json(manager.get(profilePath + "/release").body()).path("changeToken").asText();
        app.profileReleaseRepository().setDraft(1, 1, "changed-schema", "profile", "Profile 1");
        assertProblem(manager.post(profilePath + "/releases", tokenBody(token)), 409, "DRAFT_CHANGED");
        assertTrue(app.profileReleaseRepository().findCurrentNumbers(1).isEmpty());
    }

    @Test void statusShowsSeparateChangeFlagsAndToken() {
        var manager = login("manager");
        String firstToken = json(manager.get(profilePath + "/release").body()).path("changeToken").asText();
        app.profileReleaseRepository().setDraft(1, 1, "schema", "profile", "Profile 1");
        assertEquals(201, manager.post(profilePath + "/releases", tokenBody(firstToken)).statusCode());
        app.profileReleaseRepository().setDraft(1, 1, "schema-2", "profile", "Profile 1");
        JsonNode status = json(manager.get(profilePath + "/release").body());
        assertTrue(status.path("schemaChanged").asBoolean());
        assertFalse(status.path("profileChanged").asBoolean());
        assertTrue(status.path("changeToken").isTextual());
    }

    @Test void secondReleaseReturnsNumberTwoAndListShowsIt() {
        var manager = login("manager");
        String firstToken = json(manager.get(profilePath + "/release").body()).path("changeToken").asText();
        assertEquals(201, manager.post(profilePath + "/releases", tokenBody(firstToken)).statusCode());
        app.profileReleaseRepository().setDraft(1, 1, "schema", "profile-2", "Profile 1");
        String secondToken = json(manager.get(profilePath + "/release").body()).path("changeToken").asText();
        JsonNode second = json(manager.post(profilePath + "/releases", tokenBody(secondToken)).body());
        assertEquals(2, second.path("releaseNumber").asInt());
        assertEquals(2, json(manager.get(BASE).body()).path("profiles").get(0).path("currentReleaseNumber").asInt());
    }

    @Test void numbersCountPerProfile() {
        var manager = login("manager");
        String token = json(manager.get(profilePath + "/release").body()).path("changeToken").asText();
        assertEquals(201, manager.post(profilePath + "/releases", tokenBody(token)).statusCode());
        app.checkProfileRepository().create(1, "Other", "manager");
        app.profileReleaseRepository().setDraft(1, 2, "schema", "other", "Other");
        String otherToken = json(manager.get(BASE + "/Other/release").body()).path("changeToken").asText();
        assertEquals(1, json(manager.post(BASE + "/Other/releases", tokenBody(otherToken)).body()).path("releaseNumber").asInt());
    }

    @Test void statusOfTwoProfilesReflectsSharedSchema() {
        var manager = login("manager");
        app.checkProfileRepository().create(1, "Other", "manager");
        app.profileReleaseRepository().setDraft(1, 1, "schema", "profile-one", "Profile 1");
        app.profileReleaseRepository().setDraft(1, 2, "schema", "profile-two", "Other");
        for (String path : List.of(profilePath, BASE + "/Other")) {
            String token = json(manager.get(path + "/release").body()).path("changeToken").asText();
            assertEquals(201, manager.post(path + "/releases", tokenBody(token)).statusCode());
        }
        app.profileReleaseRepository().setDraft(1, 1, "schema-changed", "profile-one", "Profile 1");
        app.profileReleaseRepository().setDraft(1, 2, "schema-changed", "profile-two", "Other");
        assertTrue(json(manager.get(profilePath + "/release").body()).path("schemaChanged").asBoolean());
        assertTrue(json(manager.get(BASE + "/Other/release").body()).path("schemaChanged").asBoolean());
    }

    @Test void renameDoesNotChangeCurrentRelease() {
        var profile = app.checkProfileRepository().findByNameKey(1, "büro & küche").orElseThrow();
        app.profileReleaseRepository().setCurrent(1, profile.id(),
                new ProfileRelease(1, Instant.parse("2026-12-10T12:00:00Z"), "manager"));
        var manager = login("manager");
        var renamed = manager.put(profilePath, "{\"name\":\"Grundlage\",\"version\":0}");
        assertEquals(200, renamed.statusCode(), renamed.body());
        JsonNode release = json(manager.get(BASE + "/Grundlage/release").body()).path("currentRelease");
        assertEquals(1, release.path("releaseNumber").asInt());
    }

    private static SliceHttpClient login(String username) {
        SliceHttpClient client = new SliceHttpClient(app.httpPort());
        assertEquals(200, client.login(username).statusCode());
        return client;
    }
    private static void assertProblem(java.net.http.HttpResponse<String> response, int status, String code) {
        assertEquals(status, response.statusCode(), response.body());
        JsonNode problem = json(response.body());
        assertEquals(Set.of("type", "status", "code", "requestId"), fields(problem));
        assertEquals(code, problem.path("code").asText());
    }
    private static String tokenBody(String token) { return JSON.createObjectNode().put("changeToken", token).toString(); }
    private static JsonNode json(String body) {
        try { return JSON.readTree(body); } catch (Exception failure) { throw new AssertionError(failure); }
    }
    private static Set<String> fields(JsonNode node) {
        java.util.Set<String> names = new java.util.HashSet<>();
        node.fieldNames().forEachRemaining(names::add);
        return names;
    }
}
