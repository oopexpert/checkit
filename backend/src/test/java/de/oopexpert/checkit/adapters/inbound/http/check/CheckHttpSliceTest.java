package de.oopexpert.checkit.adapters.inbound.http.check;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.release.ProfileRelease;
import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.checkit.support.SliceHttpClient;
import de.oopexpert.checkit.support.TestApplication;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("server")
class CheckHttpSliceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String BASE = "/api/clients/Klinik%20%26%20Nord/checks";
    private static TestApplication app;

    @BeforeAll static void start() { app = TestApplication.slice(); }
    @AfterAll static void stop() { app.close(); }

    @BeforeEach
    void reset() {
        app.clientRepository().reset();
        app.clientRepository().create("Klinik & Nord", ClientName.lookupKey("Klinik & Nord"), "security_admin");
        app.checkRepository().reset();
        app.requiredRatingSource().reset();
        app.checkProfileRepository().reset();
        app.profileReleaseRepository().reset();
        app.fakeClientAccess().reset();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        app.clientAssignment().setUsernames(List.of("manager", "inspector", "anna", "ben", "security_admin"));
        app.clientAssignment().setAdministrators(Set.of("security_admin"));
        app.checkProfileRepository().create(1, "Müller & Küche", "manager");
        app.profileReleaseRepository().setCurrent(1, 1,
                new ProfileRelease(3, Instant.parse("2026-12-10T12:00:00Z"), "manager"));
        app.profileReleaseRepository().setHasRequiredRatings(1, 1, true);
    }

    @Test
    void createAndListRequireMembershipBeforeEffectsAndCsrf() {
        UUID id = UUID.randomUUID();
        String path = BASE + "/" + id;
        assertEquals(401, new SliceHttpClient(app.httpPort()).get(BASE).statusCode());
        assertProblem(login("security_admin").put(path, request("Müller & Küche")), 403, "FORBIDDEN");
        assertProblem(login("security_admin").get(BASE), 403, "FORBIDDEN");

        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        SliceHttpClient foreign = login("manager");
        assertProblem(foreign.put(path, request("Müller & Küche")), 404, "CLIENT_NOT_FOUND");
        assertProblem(foreign.get(BASE), 404, "CLIENT_NOT_FOUND");
        assertProblem(foreign.get(path), 404, "CLIENT_NOT_FOUND");
        assertEquals(List.of(), app.checkRepository().calls());

        assertEquals(List.of(), app.checkRepository().calls());
    }

    @Test
    void createReturns201AndRepeat200WithBusinessResponseOnly() {
        UUID id = UUID.randomUUID();
        SliceHttpClient inspector = login("inspector");
        var first = inspector.put(BASE + "/" + id, request("Müller & Küche"));
        assertEquals(201, first.statusCode(), first.body());
        assertFalse(first.headers().firstValue("Location").isPresent());
        JsonNode response = json(first.body());
        assertEquals(Set.of("check", "profile", "releaseNumber", "createdAt", "createdBy", "state"), fields(response));
        assertEquals(id.toString(), response.path("check").asText());
        assertEquals("Müller & Küche", response.path("profile").asText());
        assertEquals(3, response.path("releaseNumber").asInt());
        assertEquals("inspector", response.path("createdBy").asText());
        assertEquals("OPEN", response.path("state").asText());
        assertFalse(first.body().contains("databaseId") || first.body().contains("profileId"));

        var retry = inspector.put(BASE + "/" + id, request("Müller & Küche"));
        assertEquals(200, retry.statusCode(), retry.body());
        assertEquals(response, json(retry.body()));
        assertProblem(login("anna").put(BASE + "/" + id, request("Müller & Küche")), 409, "CHECK_ID_IN_USE");
    }

    @Test
    void replayOfSameWritesChangesNothing() {
        UUID id = UUID.randomUUID();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        SliceHttpClient inspector = login("anna");
        String checkPath = BASE + "/" + id;
        String profile = "Müller & Küche";

        var created = inspector.put(checkPath, request(profile));
        assertEquals(201, created.statusCode(), created.body());
        var repeatedCreate = inspector.put(checkPath, request(profile));
        assertEquals(200, repeatedCreate.statusCode(), repeatedCreate.body());
        assertEquals(json(created.body()), json(repeatedCreate.body()));

        app.releaseRequiredRatingSource().setSnapshot(1, id, new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit("WC", "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", "Boden", "Stück", 5)),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", "Boden", "sauber"),
                        new RequiredRatingSource.QualityElement("Sanitär", "Boden", "gepflegt")),
                List.of(new RequiredRatingSource.CheckElement("WC", "Boden", java.math.BigDecimal.TEN))));

        String itemPath = checkPath + "/units/WC/items/Boden";
        List<java.util.function.Supplier<java.net.http.HttpResponse<String>>> writes = List.of(
                () -> inspector.put(checkPath + "/units/WC/reason", "{\"reason\":\"Prüfobjekt-Grund\"}"),
                () -> inspector.put(checkPath + "/units/WC/reason", "{\"reason\":null}"),
                () -> inspector.put(itemPath + "/quantity", "{\"quantity\":3}"),
                () -> inspector.put(itemPath + "/ratings/sauber", "{\"value\":1}"),
                () -> inspector.put(itemPath + "/ratings", "{\"values\":{\"sauber\":1,\"gepflegt\":2}}"),
                () -> inspector.put(itemPath + "/reason", "{\"reason\":\"Grund\"}"));
        for (var write : writes) {
            assertEquals(200, write.get().statusCode());
        }

        JsonNode beforeReplay = json(inspector.get(checkPath).body());
        JsonNode beforeItem = beforeReplay.path("units").get(0).path("items").get(0).deepCopy();
        JsonNode beforeSummary = beforeReplay.path("summary").deepCopy();
        assertTrue(beforeItem.path("quantity").isNull());
        assertEquals("Grund", beforeItem.path("reason").asText());
        assertEquals(2, beforeItem.path("ratings").size());
        for (JsonNode rating : beforeItem.path("ratings")) {
            assertTrue(rating.path("value").isNull());
            assertEquals("ITEM", rating.path("reasonLevel").asText());
        }
        assertTrue(beforeSummary.path("recorded").isInt());
        assertTrue(beforeSummary.path("rated").isInt());
        assertEquals(0, beforeSummary.path("excludedUnits").asInt());
        assertTrue(beforeReplay.path("units").get(0).path("reason").isNull());

        assertEquals(200, inspector.put(itemPath + "/reason", "{\"reason\":\"Grund\"}").statusCode());
        var excludedWrite = inspector.put(itemPath + "/quantity", "{\"quantity\":3}");
        assertEquals(409, excludedWrite.statusCode());
        assertEquals("ITEM_NOT_RATED", json(excludedWrite.body()).path("code").asText());

        JsonNode afterReplay = json(inspector.get(checkPath).body());
        JsonNode afterItem = afterReplay.path("units").get(0).path("items").get(0);
        assertEquals(beforeItem, afterItem, "Wiederholte Schreibfolge muss denselben Bestand ergeben");
        assertEquals(beforeSummary.path("recorded"), afterReplay.path("summary").path("recorded"));
        assertEquals(beforeSummary.path("rated"), afterReplay.path("summary").path("rated"));
        assertEquals(beforeSummary.path("excludedUnits"), afterReplay.path("summary").path("excludedUnits"));
        assertEquals(beforeReplay.path("units").get(0).path("reason"), afterReplay.path("units").get(0).path("reason"));
        assertEquals(2, afterItem.path("ratings").size(), "Pflichtzeilen bleiben mit der Prüfmerkmal-Begründung sichtbar");
        assertEquals(Set.of("sauber", "gepflegt"), Set.of(afterItem.path("ratings").get(0)
                .path("qualityElementType").asText(), afterItem.path("ratings").get(1)
                .path("qualityElementType").asText()));
        assertTrue(afterItem.path("quantity").isNull(), "Prüfmerkmal-Begründung entfernt die Menge");
        assertEquals("Grund", afterItem.path("reason").asText(), "Begründung bleibt ein einzelner Feldwert");

        assertEquals(200, inspector.put(checkPath + "/units/WC/reason", "{\"reason\":\"Prüfobjekt-Grund\"}").statusCode());
        JsonNode afterUnitWrite = json(inspector.get(checkPath).body());
        assertEquals("Prüfobjekt-Grund", afterUnitWrite.path("units").get(0).path("reason").asText());
        assertEquals(200, inspector.put(checkPath + "/units/WC/reason", "{\"reason\":\"Prüfobjekt-Grund\"}").statusCode());
        assertEquals(afterUnitWrite, json(inspector.get(checkPath).body()),
                "wiederholte Prüfobjekt-Begründung ändert den Bestand nicht");

        JsonNode checks = json(inspector.get(BASE).body()).path("checks");
        assertEquals(1, checks.size(), "gleiche Kennung darf nur eine Prüfung anlegen");
        assertEquals(id.toString(), checks.get(0).path("check").asText());
        assertEquals(profile, checks.get(0).path("profile").asText());
    }

    @Test
    void createErrorsMapToCodesAndConflictingRequestIs409() {
        SliceHttpClient inspector = login("inspector");
        UUID id = UUID.randomUUID();
        app.profileReleaseRepository().setHasRequiredRatings(1, 1, false);
        assertProblem(inspector.put(BASE + "/" + id, request("Müller & Küche")), 422, "NO_REQUIRED_RATINGS");

        app.profileReleaseRepository().setHasRequiredRatings(1, 1, true);
        app.profileReleaseRepository().reset();
        assertProblem(inspector.put(BASE + "/" + id, request("Müller & Küche")), 409, "PROFILE_NOT_RELEASED");
        assertProblem(inspector.put(BASE + "/" + id, request("Unbekannt")), 404, "PROFILE_NOT_FOUND");
        assertProblem(inspector.put(BASE + "/not-a-uuid", request("Müller & Küche")), 404, "CHECK_NOT_FOUND");

        app.profileReleaseRepository().setCurrent(1, 1,
                new ProfileRelease(3, Instant.parse("2026-12-10T12:00:00Z"), "manager"));
        app.profileReleaseRepository().setHasRequiredRatings(1, 1, true);
        app.checkProfileRepository().create(1, "Anderes Profil", "manager");
        app.profileReleaseRepository().setCurrent(1, 2,
                new ProfileRelease(1, Instant.parse("2026-12-10T12:00:00Z"), "manager"));
        app.profileReleaseRepository().setHasRequiredRatings(1, 2, true);
        assertEquals(201, inspector.put(BASE + "/" + id, request("Müller & Küche")).statusCode());
        assertProblem(inspector.put(BASE + "/" + id, request("Anderes Profil")), 409, "CHECK_ID_IN_USE");
    }

    @Test
    void listShowsOnlyInspectorsOwnChecksAndManagerSeesCreatorWithoutIds() {
        UUID annaId = UUID.randomUUID();
        UUID benId = UUID.randomUUID();
        assertEquals(201, login("anna").put(BASE + "/" + annaId, request("Müller & Küche")).statusCode());
        assertEquals(201, login("ben").put(BASE + "/" + benId, request("Müller & Küche")).statusCode());

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        JsonNode annaChecks = json(login("anna").get(BASE).body()).path("checks");
        assertEquals(1, annaChecks.size());
        assertEquals(annaId.toString(), annaChecks.get(0).path("check").asText());
        assertFalse(annaChecks.get(0).has("createdBy"));

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        JsonNode managerChecks = json(login("manager").get(BASE).body()).path("checks");
        assertEquals(2, managerChecks.size());
        assertEquals(Set.of("anna", "ben"), Set.of(managerChecks.get(0).path("createdBy").asText(),
                managerChecks.get(1).path("createdBy").asText()));
        assertTrue(managerChecks.toString().contains("Müller & Küche"));
        assertFalse(managerChecks.toString().contains("profileId") || managerChecks.toString().contains("databaseId"));
    }

    @Test
    void structureIsReleaseBasedScopedAndContainsOnlyBusinessValues() {
        UUID id = UUID.randomUUID();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        assertEquals(201, login("anna").put(BASE + "/" + id, request("Müller & Küche")).statusCode());
        app.releaseRequiredRatingSource().setSnapshot(1, id, new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit("WC 2", "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", "Mülleimer / Eimer", "Stück", 5)),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", "Mülleimer / Eimer", "geleert"),
                        new RequiredRatingSource.QualityElement("Sanitär", "Mülleimer / Eimer", "bestückt"),
                        new RequiredRatingSource.QualityElement("Sanitär", "Mülleimer / Eimer", "entleert")),
                List.of(new RequiredRatingSource.CheckElement("WC 2", "Mülleimer / Eimer", new java.math.BigDecimal("1.25")))));

        var response = login("anna").get(BASE + "/" + id);
        assertEquals(200, response.statusCode(), response.body());
        JsonNode body = json(response.body());
        assertEquals(Set.of("check", "profile", "releaseNumber", "createdAt", "state", "units", "summary", "counts"), fields(body));
        assertEquals(0, body.path("summary").path("recorded").asInt());
        assertEquals(3, body.path("summary").path("missingRatings").size());
        assertEquals(Set.of("unit", "checkElementType", "qualityElementType"), fields(body.path("summary").path("missingRatings").get(0)));
        assertEquals("WC 2", body.path("summary").path("missingRatings").get(0).path("unit").asText());
        assertFalse(body.path("summary").toString().contains("Id"));
        assertEquals("Müller & Küche", body.path("profile").asText());
        assertEquals("WC 2", body.path("units").get(0).path("name").asText());
        assertEquals("Sanitär", body.path("units").get(0).path("category").asText());
        assertEquals("Mülleimer / Eimer", body.path("units").get(0).path("items").get(0).path("checkElementType").asText());
        assertEquals("1.25", body.path("units").get(0).path("items").get(0).path("defaultQuantity").asText());
        assertEquals(List.of("bestückt", "entleert"), List.of(body.path("units").get(0).path("items").get(0)
                .path("ratings").get(0).path("qualityElementType").asText(), body.path("units").get(0).path("items").get(0)
                .path("ratings").get(1).path("qualityElementType").asText()));
        assertTrue(body.path("units").get(0).path("items").get(0).path("quantity").isNull());
        assertTrue(body.path("units").get(0).path("items").get(0).path("ratings").get(0).path("value").isNull());
        assertEquals(1, body.path("counts").path("units").asInt());
        assertEquals(1, body.path("counts").path("items").asInt());
        assertEquals(3, body.path("counts").path("ratings").asInt());
        assertFalse(body.toString().contains("databaseId") || body.toString().contains("profileId"));

        var foreignCheck = login("ben").get(BASE + "/" + id);
        assertEquals(404, foreignCheck.statusCode(), "Prüfer liest fremde Prüfung nicht: " + foreignCheck.body());
        assertEquals("CHECK_NOT_FOUND", json(foreignCheck.body()).path("code").asText());
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        JsonNode manager = json(login("manager").get(BASE + "/" + id).body());
        assertEquals("anna", manager.path("createdBy").asText());
        assertProblem(login("security_admin").get(BASE + "/" + id), 403, "FORBIDDEN");

        SliceHttpClient owner = login("anna");
        var completed = owner.post(BASE + "/" + id + "/completion", null);
        assertEquals(200, completed.statusCode(), completed.body());
        JsonNode completedBody = json(completed.body());
        assertEquals("COMPLETED", completedBody.path("state").asText());
        assertTrue(completedBody.path("completedAt").isTextual());
        assertEquals(3, completedBody.path("summary").path("missingRatings").size());
        assertFalse(completed.body().contains("databaseId") || completed.body().contains("profileId"));
        assertProblem(owner.post(BASE + "/" + id + "/completion", null), 409, "CHECK_COMPLETED");
    }

    @Test
    void completionRouteRequiresOwnerInspectorAndMembership() {
        UUID id = UUID.randomUUID();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        assertEquals(201, login("anna").put(BASE + "/" + id, request("Müller & Küche")).statusCode());
        String completion = BASE + "/" + id + "/completion";

        assertProblem(login("security_admin").post(completion, null), 403, "FORBIDDEN");
        assertProblem(login("ben").post(completion, null), 404, "CHECK_NOT_FOUND");
        assertEquals("OPEN", json(login("anna").get(BASE + "/" + id).body()).path("state").asText());

        List<String> callsBeforeForeignMembership = app.checkRepository().calls();
        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.INSPECTOR));
        assertProblem(login("anna").post(completion, null), 404, "CLIENT_NOT_FOUND");
        assertEquals(callsBeforeForeignMembership, app.checkRepository().calls());
    }

    @Test
    void reopenRouteRequiresManagerAndReturnsOpenCheck() {
        UUID id = UUID.randomUUID();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        assertEquals(201, login("anna").put(BASE + "/" + id, request("Müller & Küche")).statusCode());
        String completion = BASE + "/" + id + "/completion";
        assertEquals(200, login("anna").post(completion, null).statusCode());
        var deniedInspector = login("anna").delete(completion);
        assertProblem(deniedInspector, 403, "FORBIDDEN");
        assertProblem(login("security_admin").delete(completion), 403, "FORBIDDEN");

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        assertProblem(login("ben").delete(completion), 404, "CLIENT_NOT_FOUND");
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        var reopened = login("manager").delete(completion);
        assertEquals(200, reopened.statusCode(), reopened.body());
        JsonNode body = json(reopened.body());
        assertEquals("OPEN", body.path("state").asText());
        assertFalse(body.has("completedAt"));
        assertEquals("anna", body.path("createdBy").asText());
        assertProblem(login("manager").delete(completion), 409, "CHECK_NOT_COMPLETED");
        assertEquals("COMPLETED", json(login("manager").post(completion, null).body()).path("state").asText());
    }

    @Test
    void structureRouteRejectsNonUuidWithCheckNotFound() {
        assertProblem(login("inspector").get(BASE + "/not-a-uuid"), 404, "CHECK_NOT_FOUND");
    }

    @Test
    void deleteRequiresMembershipOwnershipAndStateAndReturnsNoContent() {
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        UUID annaId = UUID.randomUUID();
        UUID benId = UUID.randomUUID();
        UUID openId = UUID.randomUUID();
        assertEquals(201, login("anna").put(BASE + "/" + annaId, request("Müller & Küche")).statusCode());
        assertEquals(201, login("ben").put(BASE + "/" + benId, request("Müller & Küche")).statusCode());
        assertEquals(201, login("anna").put(BASE + "/" + openId, request("Müller & Küche")).statusCode());
        String annaPath = BASE + "/" + annaId;
        String benPath = BASE + "/" + benId;
        String openPath = BASE + "/" + openId;
        assertProblem(login("security_admin").delete(annaPath), 403, "FORBIDDEN");
        assertProblem(login("anna").delete(benPath), 404, "CHECK_NOT_FOUND");
        app.releaseRequiredRatingSource().setSnapshot(1, openId, new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit("WC", "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", "Boden", "Stück", 5)),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", "Boden", "sauber")),
                List.of(new RequiredRatingSource.CheckElement("WC", "Boden", java.math.BigDecimal.TEN))));
        SliceHttpClient owner = login("anna");
        assertEquals(200, owner.put(BASE + "/" + openId + "/units/WC/items/Boden/quantity", "{\"quantity\":2}").statusCode());
        assertEquals(200, owner.put(BASE + "/" + openId + "/units/WC/items/Boden/ratings/sauber", "{\"value\":1}").statusCode());
        JsonNode summary = json(owner.get(openPath).body()).path("summary");
        assertEquals(1, summary.path("recorded").asInt());
        assertEquals(1, summary.path("rated").asInt());
        assertEquals(204, owner.delete(openPath).statusCode());
        assertProblem(owner.get(openPath), 404, "CHECK_NOT_FOUND");

        assertEquals(200, login("anna").post(annaPath + "/completion", null).statusCode());
        assertProblem(login("anna").delete(annaPath), 403, "FORBIDDEN");

        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        assertEquals(204, login("manager").delete(annaPath).statusCode());
        assertEquals(404, login("manager").get(annaPath).statusCode());
        assertProblem(login("manager").delete(annaPath), 404, "CHECK_NOT_FOUND");

        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.INSPECTOR));
        assertProblem(login("anna").delete(benPath), 404, "CLIENT_NOT_FOUND");
    }

    private static String request(String profile) { return JSON.createObjectNode().put("profile", profile).toString(); }
    private static SliceHttpClient login(String username) {
        SliceHttpClient client = new SliceHttpClient(app.httpPort());
        assertEquals(200, client.login(username).statusCode());
        return client;
    }
    private static JsonNode json(String body) {
        try { return JSON.readTree(body); } catch (Exception failure) { throw new AssertionError(failure); }
    }
    private static Set<String> fields(JsonNode node) {
        java.util.Set<String> result = new java.util.HashSet<>();
        node.fieldNames().forEachRemaining(result::add);
        return result;
    }
    private static void assertProblem(java.net.http.HttpResponse<String> response, int status, String code) {
        assertEquals(status, response.statusCode(), response.body());
        assertEquals(code, json(response.body()).path("code").asText());
    }
}
