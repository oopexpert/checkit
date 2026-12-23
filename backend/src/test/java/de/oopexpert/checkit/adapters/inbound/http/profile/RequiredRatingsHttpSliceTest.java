package de.oopexpert.checkit.adapters.inbound.http.profile;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.checkit.support.SliceHttpClient;
import de.oopexpert.checkit.support.TestApplication;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.math.BigDecimal;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("server")
class RequiredRatingsHttpSliceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static TestApplication app;
    private String path;

    @BeforeAll static void start() { app = TestApplication.slice(); }
    @AfterAll static void stop() { app.close(); }

    @BeforeEach void reset() {
        app.clientRepository().reset();
        app.clientRepository().create("Klinik Nord", ClientName.lookupKey("Klinik Nord"), "security_admin");
        app.clientRepository().create("Fremder Mandant", ClientName.lookupKey("Fremder Mandant"), "security_admin");
        app.checkProfileRepository().reset();
        app.checkProfileRepository().create(1, "Prüfprofil", "manager");
        app.checkProfileRepository().create(1, "Zweitprofil", "manager");
        app.checkProfileRepository().create(2, "Fremdprofil", "manager");
        app.checkProfileRepository().resetCalls();
        app.fakeClientAccess().reset();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        app.clientAssignment().setUsernames(List.of("manager", "inspector", "security_admin"));
        app.clientAssignment().setAdministrators(Set.of("security_admin"));
        app.requiredRatingSource().reset();
        path = "/api/clients/Klinik%20Nord/profiles/Pr%C3%BCfprofil/required-ratings";
    }

    @Test
    void requiresManagerHidesForeignClientAndReadsOnly() {
        app.requiredRatingSource().setSnapshot(new RequiredRatingSource(List.of(
                new RequiredRatingSource.Unit("WC 1", "Sanitär"), new RequiredRatingSource.Unit("Ähre", "Leer")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", "Sauberkeit", "m²", 5)),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", "Sauberkeit", "Sichtbar sauber")),
                 List.of(new RequiredRatingSource.CheckElement("WC 1", "Sauberkeit", new BigDecimal("12.500")))));
        var anonymous = new SliceHttpClient(app.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.get(path).statusCode());
        var administrator = login("security_admin");
        assertProblem(administrator.get(path), 403, "FORBIDDEN");
        assertProblem(login("password-change-required-admin").get(path), 403, "PASSWORD_CHANGE_REQUIRED");
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        assertProblem(login("inspector").get(path), 403, "FORBIDDEN");
        app.fakeClientAccess().setClientRoles(Map.of());
        assertProblem(login("manager").get(path), 404, "CLIENT_NOT_FOUND");
        assertEquals(List.of(), app.checkProfileRepository().calls());
        assertEquals(List.of(), app.requiredRatingSource().calls());

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        var manager = login("manager");
        app.checkProfileRepository().resetCalls();
        app.requiredRatingSource().resetCalls();
        String foreignClient = path.replace("Klinik%20Nord", "Fremder%20Mandant").replace("Pr%C3%BCfprofil", "Fremdprofil");
        assertProblem(manager.get(foreignClient), 404, "CLIENT_NOT_FOUND");
        assertEquals(List.of(), app.checkProfileRepository().calls());
        assertEquals(List.of(), app.requiredRatingSource().calls());

        assertProblem(manager.get(path.replace("Pr%C3%BCfprofil", "Fremdprofil")), 404, "PROFILE_NOT_FOUND");
        assertProblem(manager.get(path.replace("Pr%C3%BCfprofil", "Missing")), 404, "PROFILE_NOT_FOUND");
        assertEquals(List.of(), app.requiredRatingSource().calls());
        app.checkProfileRepository().resetCalls();
        app.requiredRatingSource().resetCalls();
        String responseBody = manager.get(path).body();
        JsonNode response = json(responseBody);
        assertEquals(Set.of("profile", "total", "groups", "uncoveredUnitsUnderTest"), fields(response));
        assertEquals(Set.of("name"), fields(response.path("profile")));
        assertEquals("Prüfprofil", response.path("profile").path("name").asText());
        assertEquals(1, response.path("total").asInt());
        assertEquals(Set.of("unitUnderTest", "category", "ratings"), fields(response.path("groups").get(0)));
        assertEquals("WC 1", response.path("groups").get(0).path("unitUnderTest").asText());
        assertEquals(Set.of("checkElementType", "unit", "qualityElementType", "defaultQuantity"),
                fields(response.path("groups").get(0).path("ratings").get(0)));
        assertEquals(12.5, response.path("groups").get(0).path("ratings").get(0).path("defaultQuantity").asDouble());
        assertTrue(responseBody.contains("\"defaultQuantity\":12.5}"), responseBody);
        assertEquals(Set.of("name", "category"), fields(response.path("uncoveredUnitsUnderTest").get(0)));
        assertEquals("Ähre", response.path("uncoveredUnitsUnderTest").get(0).path("name").asText());
        assertFalse(response.toString().contains("\"id\""));
        assertEquals(List.of("load:1:1"), app.requiredRatingSource().calls());

        app.requiredRatingSource().resetCalls();
        app.requiredRatingSource().setSnapshot(new RequiredRatingSource(List.of(), List.of(), List.of(), List.of()));
        JsonNode empty = json(manager.get(path).body());
        assertEquals(0, empty.path("total").asInt());
        assertTrue(empty.path("groups").isEmpty());
        assertTrue(empty.path("uncoveredUnitsUnderTest").isEmpty());
        assertEquals(List.of("load:1:1"), app.requiredRatingSource().calls());
    }

    private static SliceHttpClient login(String username) {
        SliceHttpClient client = new SliceHttpClient(app.httpPort());
        assertEquals(200, client.login(username).statusCode());
        return client;
    }
    private static void assertProblem(HttpResponse<String> response, int status, String code) {
        assertEquals(status, response.statusCode(), response.body());
        JsonNode problem = json(response.body());
        assertEquals(code, problem.path("code").asText());
        assertEquals(Set.of("type", "status", "code", "requestId"), fields(problem));
    }
    private static JsonNode json(String body) {
        try { return JSON.readTree(body); } catch (Exception failure) { throw new AssertionError(failure); }
    }
    private static Set<String> fields(JsonNode node) {
        java.util.Set<String> result = new java.util.HashSet<>();
        node.fieldNames().forEachRemaining(result::add);
        return result;
    }
}
