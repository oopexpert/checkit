package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.ClientRole;
import de.oopexpert.checkit.domain.ProfileRelease;
import de.oopexpert.checkit.domain.ReleaseConflictException;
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
        assertEquals(401, anonymous.post(profilePath + "/releases", "").statusCode());

        assertProblem(login("security_admin").get(profilePath + "/release"), 403, "FORBIDDEN");
        assertProblem(login("security_admin").post(profilePath + "/releases", ""), 403, "FORBIDDEN");
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        assertProblem(login("inspector").get(profilePath + "/release"), 403, "FORBIDDEN");
        assertProblem(login("inspector").post(profilePath + "/releases", ""), 403, "FORBIDDEN");
        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        var foreign = login("manager");
        assertProblem(foreign.get(profilePath + "/release"), 404, "CLIENT_NOT_FOUND");
        assertProblem(foreign.post(profilePath + "/releases", ""), 404, "CLIENT_NOT_FOUND");
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        assertProblem(login("manager").postWithoutCsrf(profilePath + "/releases", "{}"), 403, "CSRF_INVALID");
        assertEquals(List.of(), app.profileReleaseRepository().calls());
        assertEquals(List.of(), app.checkProfileRepository().calls());
    }

    @Test void currentAndReleaseReturnOnlyBusinessFieldsAndEncodeUnicodePath() {
        var manager = login("manager");
        JsonNode absent = json(manager.get(profilePath + "/release").body());
        assertEquals(Set.of("currentRelease"), fields(absent));
        assertTrue(absent.path("currentRelease").isNull());

        var response = manager.post(profilePath + "/releases", "");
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
        assertFalse(manager.get(profilePath.replace("B%C3%BCro%20%26%20K%C3%BCche", "%C3%84hre") + "/release")
                .body().contains("\"id\""));
    }

    @Test void missingProfileAndReleaseConflictsUseStableProblemCodes() {
        var manager = login("manager");
        assertProblem(manager.get(BASE + "/Missing/release"), 404, "PROFILE_NOT_FOUND");
        assertProblem(manager.post(BASE + "/Missing/releases", ""), 404, "PROFILE_NOT_FOUND");

        assertEquals(201, manager.post(profilePath + "/releases", "").statusCode());
        assertProblem(manager.post(profilePath + "/releases", ""), 409, "NOTHING_TO_RELEASE");
        app.profileReleaseRepository().failFreezeWith(new ReleaseConflictException());
        assertProblem(manager.post(profilePath + "/releases", ""), 409, "RELEASE_CONFLICT");
        assertEquals(1, app.profileReleaseRepository().findCurrentNumbers(1).size());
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
    private static JsonNode json(String body) {
        try { return JSON.readTree(body); } catch (Exception failure) { throw new AssertionError(failure); }
    }
    private static Set<String> fields(JsonNode node) {
        java.util.Set<String> names = new java.util.HashSet<>();
        node.fieldNames().forEachRemaining(names::add);
        return names;
    }
}
