package de.oopexpert.checkit.adapters.inbound.http.check;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.release.ProfileRelease;
import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.check.CheckState;
import de.oopexpert.checkit.support.SliceHttpClient;
import de.oopexpert.checkit.support.TestApplication;
import java.math.BigDecimal;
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
class CheckEntryHttpSliceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String BASE = "/api/clients/Klinik/checks";
    private static final String UNIT = "WC 1";
    private static final String ITEM = "Mülleimer / Eimer";
    private static final String QUALITY = "bestückt";
    private static TestApplication app;
    private static UUID check;

    @BeforeAll static void start() { app = TestApplication.slice(); }
    @AfterAll static void stop() { app.close(); }

    @BeforeEach
    void setUp() {
        app.clientRepository().reset();
        app.clientRepository().create("Klinik", ClientName.lookupKey("Klinik"), "security_admin");
        app.checkRepository().reset(); app.checkEntryRepository().reset(); app.releaseRequiredRatingSource().reset();
        app.checkProfileRepository().reset(); app.profileReleaseRepository().reset(); app.fakeClientAccess().reset();
        app.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        app.clientAssignment().setUsernames(List.of("anna", "ben", "security_admin"));
        app.clientAssignment().setAdministrators(Set.of("security_admin"));
        app.checkProfileRepository().create(1, "Profil", "manager");
        app.profileReleaseRepository().setCurrent(1, 1, new ProfileRelease(1, Instant.EPOCH, "manager"));
        app.profileReleaseRepository().setHasRequiredRatings(1, 1, true);
        check = UUID.randomUUID();
        assertEquals(201, login().put(BASE + "/" + check, "{\"profile\":\"Profil\"}").statusCode());
        app.releaseRequiredRatingSource().setSnapshot(1, check, new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit(UNIT, "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", ITEM, "Stück", 5)),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", ITEM, QUALITY)),
                List.of(new RequiredRatingSource.CheckElement(UNIT, ITEM, new BigDecimal("3")))));
    }

    @Test
    void structureListsItemsByLevel() throws Exception {
        SliceHttpClient client = login();
        app.releaseRequiredRatingSource().setSnapshot(1, check, levelSnapshot(9, 3, 1, 3));

        var response = client.get(BASE + "/" + check);
        assertEquals(200, response.statusCode(), response.body());
        JsonNode structure = json(response.body());
        assertEquals(List.of("Fussboden", "Spiegel", "Waschbecken", "Decke"), itemNames(structure));
        assertEquals(List.of("Fussboden", "Spiegel", "Waschbecken", "Decke"),
                names(structure.path("summary").path("missingRatings"), "checkElementType"),
                "fehlende Bewertungen folgen der Serverreihenfolge");
        assertTrue(!response.body().contains("\"level\":"), "die Ebene ist nicht Teil der Check-Schnittstelle");
        assertTrue(!response.body().contains("\"importance\":"), "die Gewichtung ist nicht Teil der Check-Schnittstelle");
    }

    @Test
    void twoChecksOnDifferentReleasesKeepTheirOwnOrder() throws Exception {
        SliceHttpClient client = login();
        UUID newer = UUID.randomUUID();
        assertEquals(201, client.put(BASE + "/" + newer, "{\"profile\":\"Profil\"}").statusCode());
        // The snapshot of a check is the frozen state of its release: older release (Decke first), newer release (Decke last).
        app.releaseRequiredRatingSource().setSnapshot(1, check, levelSnapshot(1, 3, 5, 3));
        app.releaseRequiredRatingSource().setSnapshot(1, newer, levelSnapshot(9, 3, 1, 3));

        assertEquals(List.of("Decke", "Spiegel", "Waschbecken", "Fussboden"), itemNames(json(client.get(BASE + "/" + check).body())));
        assertEquals(List.of("Fussboden", "Spiegel", "Waschbecken", "Decke"), itemNames(json(client.get(BASE + "/" + newer).body())));
        assertEquals(List.of("Decke", "Spiegel", "Waschbecken", "Fussboden"), itemNames(json(client.get(BASE + "/" + check).body())),
                "die zuerst begonnene Pruefung bleibt unveraendert");
    }

    /** Levels for Decke, Waschbecken, Fussboden, Spiegel (in this order of assignment). */
    private static RequiredRatingSource levelSnapshot(int decke, int waschbecken, int fussboden, int spiegel) {
        String[] items = {"Decke", "Waschbecken", "Fussboden", "Spiegel"};
        int[] levels = {decke, waschbecken, fussboden, spiegel};
        List<RequiredRatingSource.Assignment> assignments = new java.util.ArrayList<>();
        List<RequiredRatingSource.QualityElement> qualities = new java.util.ArrayList<>();
        for (int index = 0; index < items.length; index++) {
            assignments.add(new RequiredRatingSource.Assignment("Cat", items[index], "pcs", levels[index]));
            qualities.add(new RequiredRatingSource.QualityElement("Cat", items[index], "clean"));
        }
        return new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("WC 2", "Cat")), assignments, qualities, List.of());
    }

    private static List<String> itemNames(JsonNode structure) {
        return names(structure.path("units").get(0).path("items"), "checkElementType");
    }

    private static List<String> names(JsonNode array, String field) {
        List<String> result = new java.util.ArrayList<>();
        array.forEach(node -> result.add(node.path(field).asText()));
        return result;
    }

    @Test
    void quantityAndRatingRoundTripReturnsBusinessValuesWithoutIdentifiers() throws Exception {
        SliceHttpClient client = login();
        assertEquals(403, client.putWithoutCsrf(quantityPath(), "{\"quantity\":3}").statusCode());

        var quantity = client.put(quantityPath(), "{\"quantity\":3}");
        assertEquals(200, quantity.statusCode(), quantity.body());
        assertEquals("3", json(quantity.body()).path("item").path("quantity").asText());
        var rating = client.put(ratingPath(), "{\"value\":2}");
        assertEquals(200, rating.statusCode(), rating.body());
        JsonNode item = json(rating.body()).path("item");
        assertEquals("2", item.path("ratings").get(0).path("value").asText());
        assertEquals("RATED", item.path("ratings").get(0).path("state").asText());
        assertTrue(!rating.body().contains("databaseId") && !rating.body().contains("qualityId"));

        JsonNode structure = json(client.get(BASE + "/" + check).body());
        JsonNode stored = structure.path("units").get(0).path("items").get(0);
        assertEquals("3", stored.path("quantity").asText());
        assertEquals("2", stored.path("ratings").get(0).path("value").asText());
        assertEquals(1, structure.path("summary").path("rated").asInt());
        assertEquals(1, structure.path("summary").path("recorded").asInt());
        assertEquals(0, structure.path("summary").path("missing").asInt());
        assertTrue(structure.path("summary").path("zeroQuantityItems").isMissingNode());

        var clear = client.put(ratingPath(), "{\"value\":null}");
        assertEquals(200, clear.statusCode(), clear.body());
        assertTrue(json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0)
                .path("ratings").get(0).path("value").isNull());
    }

    @Test
    void ratingReasonIsIdempotentAndUpdatesReadModelAndSummary() throws Exception {
        SliceHttpClient client = login();
        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(200, client.put(ratingPath(), "{\"value\":2}").statusCode());

        var reason = client.put(ratingReasonPath(), "{\"reason\":\"  nicht sichtbar  \"}");
        assertEquals(200, reason.statusCode(), reason.body());
        JsonNode reasonedRating = json(reason.body()).path("item").path("ratings").get(0);
        assertTrue(reasonedRating.path("value").isNull());
        assertEquals("REASONED", reasonedRating.path("state").asText());
        assertEquals("nicht sichtbar", reasonedRating.path("reason").asText());
        assertEquals("RATING", reasonedRating.path("reasonLevel").asText());

        var repeated = client.put(ratingReasonPath(), "{\"reason\":\"nicht sichtbar\"}");
        assertEquals(200, repeated.statusCode(), repeated.body());
        assertEquals(reasonedRating, json(repeated.body()).path("item").path("ratings").get(0));

        JsonNode summary = json(client.get(BASE + "/" + check).body()).path("summary");
        assertEquals(1, summary.path("total").asInt());
        assertEquals(1, summary.path("rated").asInt());
        assertEquals(0, summary.path("recorded").asInt());
        assertEquals(0, summary.path("missing").asInt());
        assertEquals(0, summary.path("missingRatings").size());
        assertEquals(1, summary.path("notRatedRatings").asInt());

        assertEquals(200, client.put(ratingPath(), "{\"value\":null}").statusCode(),
                "einen Wert leeren lässt die Zeilenbegründung bestehen");
        JsonNode retainedReason = json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0)
                .path("ratings").get(0);
        assertEquals("nicht sichtbar", retainedReason.path("reason").asText());
        assertEquals("RATING", retainedReason.path("reasonLevel").asText());

        assertEquals(200, client.put(ratingPath(), "{\"value\":1}").statusCode());
        JsonNode replaced = json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0)
                .path("ratings").get(0);
        assertEquals("RATED", replaced.path("state").asText());
        assertTrue(replaced.path("reason").isNull());
        assertTrue(replaced.path("reasonLevel").isNull());
    }

    @Test
    void ratingReasonMapsValidationMissingObjectsAccessAndCompletedCheck() throws Exception {
        SliceHttpClient owner = login();
        var blank = owner.put(ratingReasonPath(), "{\"reason\":\"   \"}");
        assertEquals(422, blank.statusCode(), blank.body());
        assertEquals("VALIDATION_FAILED", json(blank.body()).path("code").asText());
        assertEquals("REASON_REQUIRED", json(blank.body())
                .path("fieldErrors").get(0).path("code").asText());
        var tooLong = owner.put(ratingReasonPath(), "{\"reason\":\"" + "x".repeat(501) + "\"}");
        assertEquals(422, tooLong.statusCode(), tooLong.body());
        assertEquals("REASON_TOO_LONG", json(tooLong.body()).path("fieldErrors").get(0).path("code").asText());

        var missingQuality = owner.put(path() + "/ratings/unknown/reason", "{\"reason\":\"Grund\"}");
        assertEquals(404, missingQuality.statusCode(), missingQuality.body());
        assertEquals("CHECK_ITEM_NOT_FOUND", json(missingQuality.body()).path("code").asText());
        var missingCheck = owner.put(BASE + "/" + UUID.randomUUID() + "/units/" + encode(UNIT) + "/items/"
                + encode(ITEM) + "/ratings/" + encode(QUALITY) + "/reason", "{\"reason\":\"Grund\"}");
        assertEquals(404, missingCheck.statusCode(), missingCheck.body());
        assertEquals("CHECK_NOT_FOUND", json(missingCheck.body()).path("code").asText());

        assertEquals(403, loginAs("security_admin").put(ratingReasonPath(), "{\"reason\":\"Grund\"}").statusCode());
        assertEquals(201, loginAs("ben").put(BASE + "/" + UUID.randomUUID(), "{\"profile\":\"Profil\"}").statusCode());
        assertEquals(404, loginAs("ben").put(ratingReasonPath(), "{\"reason\":\"Grund\"}").statusCode());

        var completedCheck = app.checkRepository().complete(new CheckScope(1, "anna"), check);
        assertEquals(CheckState.COMPLETED, completedCheck.state(), "der Fake muss die Prüfung tatsächlich abschließen");
        var completed = owner.put(ratingReasonPath(), "{\"reason\":\"Grund\"}");
        assertEquals(409, completed.statusCode(), completed.body());
        assertEquals("CHECK_COMPLETED", json(completed.body()).path("code").asText());
        assertTrue(app.checkEntryRepository().calls().stream().noneMatch(call -> call.startsWith("putRatingNote:")),
                "die Sperre muss vor dem Repository-Schreiben greifen");
    }

    @Test
    void itemReasonRemovesLowerStateAndRejectsLowerWrites() throws Exception {
        SliceHttpClient client = login();
        app.releaseRequiredRatingSource().setSnapshot(1, check, new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit(UNIT, "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", ITEM, "Stück", 5)),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", ITEM, QUALITY),
                        new RequiredRatingSource.QualityElement("Sanitär", ITEM, "gereinigt")),
                List.of(new RequiredRatingSource.CheckElement(UNIT, ITEM, new BigDecimal("3")))));
        String secondRatingPath = path() + "/ratings/" + encode("gereinigt");
        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(200, client.put(ratingPath(), "{\"value\":2}").statusCode());
        assertEquals(200, client.put(secondRatingPath, "{\"value\":1}").statusCode());
        assertEquals(200, client.put(path() + "/ratings/" + encode(QUALITY) + "/reason", "{\"reason\":\"Zeilengrund\"}").statusCode());

        var itemReason = client.put(path() + "/reason", "{\"reason\":\"  nicht erforderlich  \"}");
        assertEquals(200, itemReason.statusCode(), itemReason.body());
        JsonNode item = json(itemReason.body()).path("item");
        assertTrue(item.path("quantity").isNull());
        assertEquals("nicht erforderlich", item.path("reason").asText());
        assertEquals(2, item.path("ratings").size());
        for (JsonNode rating : item.path("ratings")) {
            assertTrue(rating.path("value").isNull());
            assertEquals("REASONED", rating.path("state").asText());
            assertEquals("nicht erforderlich", rating.path("reason").asText());
            assertEquals("ITEM", rating.path("reasonLevel").asText());
        }
        var repeated = client.put(path() + "/reason", "{\"reason\":\"nicht erforderlich\"}");
        assertEquals(200, repeated.statusCode(), repeated.body());
        assertEquals(item, json(repeated.body()).path("item"));
        JsonNode summary = json(client.get(BASE + "/" + check).body()).path("summary");
        assertEquals(1, summary.path("reasonedItems").asInt());
        assertEquals(0, summary.path("notRatedRatings").asInt());
        assertEquals(0, summary.path("recorded").asInt());
        assertEquals(0, summary.path("missing").asInt());

        assertItemNotRated(client.put(quantityPath(), "{\"quantity\":1}"));
        assertItemNotRated(client.put(ratingPath(), "{\"value\":1}"));
        assertItemNotRated(client.put(path() + "/ratings/" + encode("gereinigt") + "/reason",
                "{\"reason\":\"anderer Grund\"}"));
        var blank = client.put(path() + "/reason", "{\"reason\":\"   \"}");
        assertEquals(422, blank.statusCode());
        assertEquals("REASON_REQUIRED", json(blank.body())
                .path("fieldErrors").get(0).path("code").asText());

        assertEquals(200, client.put(path() + "/reason", "{\"reason\":null}").statusCode());
        JsonNode cleared = json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0);
        assertTrue(cleared.path("quantity").isNull());
        assertTrue(cleared.path("reason").isNull());
        for (JsonNode rating : cleared.path("ratings")) {
            assertTrue(rating.path("value").isNull());
            assertEquals("MISSING", rating.path("state").asText());
        }

        long writesBeforeCompletion = app.checkEntryRepository().calls().stream().filter(call -> call.startsWith("putReason:")).count();
        app.checkRepository().complete(new CheckScope(1, "anna"), check);
        var completed = client.put(path() + "/reason", "{\"reason\":\"nach Abschluss\"}");
        assertEquals(409, completed.statusCode(), completed.body());
        assertConflict(completed, "CHECK_COMPLETED");
        assertEquals(writesBeforeCompletion, app.checkEntryRepository().calls().stream().filter(call -> call.startsWith("putReason:")).count(),
                "abgeschlossene Prüfung darf keinen weiteren Repository-Schreibaufruf erhalten");
    }

    @Test
    void unitReasonIsIdempotentAndIncludedInReadModelAndSummary() throws Exception {
        SliceHttpClient anonymous = new SliceHttpClient(app.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.put(unitReasonPath(), "{\"reason\":\"Grund\"}").statusCode());
        SliceHttpClient client = login();
        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(200, client.put(ratingPath(), "{\"value\":2}").statusCode());

        var excluded = client.put(unitReasonPath(), "{\"reason\":\"  komplett nicht bewertet  \"}");
        assertEquals(200, excluded.statusCode(), excluded.body());
        JsonNode unit = json(excluded.body()).path("unit");
        assertEquals(UNIT, unit.path("name").asText());
        assertEquals("Sanitär", unit.path("category").asText());
        assertEquals("komplett nicht bewertet", unit.path("reason").asText());
        JsonNode item = unit.path("items").get(0);
        assertTrue(item.path("quantity").isNull());
        JsonNode rating = item.path("ratings").get(0);
        assertTrue(rating.path("value").isNull());
        assertEquals("REASONED", rating.path("state").asText());
        assertEquals("komplett nicht bewertet", rating.path("reason").asText());
        assertEquals("UNIT", rating.path("reasonLevel").asText());

        var repeated = client.put(unitReasonPath(), "{\"reason\":\"komplett nicht bewertet\"}");
        assertEquals(200, repeated.statusCode(), repeated.body());
        assertEquals(unit, json(repeated.body()).path("unit"));
        var blockedWrite = client.put(quantityPath(), "{\"quantity\":2}");
        assertConflict(blockedWrite, "UNIT_EXCLUDED");
        assertConflict(client.put(ratingPath(), "{\"value\":1}"), "UNIT_EXCLUDED");

        JsonNode structure = json(client.get(BASE + "/" + check).body());
        JsonNode storedUnit = structure.path("units").get(0);
        assertEquals("komplett nicht bewertet", storedUnit.path("reason").asText());
        assertTrue(structure.path("units").get(0).path("items").get(0).path("ratings").get(0)
                .path("reasonLevel").asText().equals("UNIT"));
        JsonNode summary = structure.path("summary");
        assertEquals(1, summary.path("total").asInt());
        assertEquals(1, summary.path("rated").asInt());
        assertEquals(0, summary.path("recorded").asInt());
        assertEquals(0, summary.path("missing").asInt());
        assertEquals(0, summary.path("missingRatings").size());
        assertEquals(1, summary.path("excludedUnits").asInt());
        assertEquals(List.of("WC 1"), JSON.convertValue(summary.path("excludedUnitNames"),
                JSON.getTypeFactory().constructCollectionType(List.class, String.class)));

        var restored = client.put(unitReasonPath(), "{\"reason\":null}");
        assertEquals(200, restored.statusCode(), restored.body());
        assertTrue(json(restored.body()).path("unit").path("reason").isNull());
        JsonNode restoredItem = json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0);
        assertTrue(restoredItem.path("quantity").isNull());
        JsonNode restoredRating = restoredItem.path("ratings").get(0);
        assertTrue(restoredRating.path("value").isNull());
        assertEquals("MISSING", restoredRating.path("state").asText());
        JsonNode restoredSummary = json(client.get(BASE + "/" + check).body()).path("summary");
        assertEquals(0, restoredSummary.path("excludedUnits").asInt());
        assertEquals(1, restoredSummary.path("total").asInt());
        assertEquals(0, restoredSummary.path("rated").asInt());
        assertEquals(1, restoredSummary.path("missing").asInt());
        assertEquals(1, restoredSummary.path("missingRatings").size());

        var blank = client.put(unitReasonPath(), "{\"reason\":\"   \"}");
        assertEquals(422, blank.statusCode(), blank.body());
        assertEquals("VALIDATION_FAILED", json(blank.body()).path("code").asText());
        assertEquals("REASON_REQUIRED", json(blank.body()).path("fieldErrors").get(0).path("code").asText());
        var tooLong = client.put(unitReasonPath(), "{\"reason\":\"" + "x".repeat(501) + "\"}");
        assertEquals(422, tooLong.statusCode(), tooLong.body());
        assertEquals("REASON_TOO_LONG", json(tooLong.body()).path("fieldErrors").get(0).path("code").asText());
        var missingUnit = client.put(BASE + "/" + check + "/units/unknown/reason", "{\"reason\":\"Grund\"}");
        assertEquals(404, missingUnit.statusCode(), missingUnit.body());
        assertEquals("CHECK_ITEM_NOT_FOUND", json(missingUnit.body()).path("code").asText());
        var missingCheck = client.put(BASE + "/" + UUID.randomUUID() + "/units/" + encode(UNIT) + "/reason",
                "{\"reason\":\"Grund\"}");
        assertEquals(404, missingCheck.statusCode(), missingCheck.body());
        assertEquals("CHECK_NOT_FOUND", json(missingCheck.body()).path("code").asText());
        assertEquals(403, loginAs("security_admin").put(unitReasonPath(), "{\"reason\":\"Grund\"}").statusCode());
        SliceHttpClient foreignInspector = loginAs("ben");
        assertEquals(201, foreignInspector.put(BASE + "/" + UUID.randomUUID(), "{\"profile\":\"Profil\"}").statusCode());
        var foreignOwner = foreignInspector.put(unitReasonPath(), "{\"reason\":\"Grund\"}");
        assertEquals(404, foreignOwner.statusCode(), foreignOwner.body());

        long writesBeforeCompletion = app.checkEntryRepository().calls().stream()
                .filter(call -> call.startsWith("putUnitReason:")).count();
        app.checkRepository().complete(new CheckScope(1, "anna"), check);
        app.checkRepository().reportOpenForNextFind();
        SliceHttpClient completedOwner = new SliceHttpClient(app.httpPort());
        assertEquals(200, completedOwner.login("anna").statusCode());
        var completed = completedOwner.put(unitReasonPath(), "{\"reason\":\"Grund\"}");
        assertConflict(completed, "CHECK_COMPLETED");
        long writesAfterCompletion = app.checkEntryRepository().calls().stream()
                .filter(call -> call.startsWith("putUnitReason:")).count();
        assertEquals(writesBeforeCompletion, writesAfterCompletion,
                "abgeschlossene Prüfung darf keinen Repository-Schreibaufruf erhalten");
    }

    @Test
    void commentRouteRequiresMembershipOwnershipAndCsrf() throws Exception {
        String body = "{\"notRated\":false,\"comment\":\"Spiegel gesprungen\"}";
        assertEquals(403, login().putWithoutCsrf(commentPath(), body).statusCode(), "CSRF-Nachweis fehlt");
        SliceHttpClient anonymous = new SliceHttpClient(app.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.put(commentPath(), body).statusCode());
        assertEquals(403, loginAs("security_admin").put(commentPath(), body).statusCode(), "Administrator darf nicht pruefen");
        assertEquals(201, loginAs("ben").put(BASE + "/" + UUID.randomUUID(), "{\"profile\":\"Profil\"}").statusCode());
        assertEquals(404, loginAs("ben").put(commentPath(), body).statusCode(), "fremde Pruefung (vorhanden) bleibt verborgen");
        String invalidBody = "{\"comment\":\"x\"}";
        assertEquals(403, loginAs("security_admin").put(commentPath(), invalidBody).statusCode(), "Recht vor Eingabepruefung");
        assertEquals(404, loginAs("ben").put(commentPath(), invalidBody).statusCode(), "Eigentum vor Eingabepruefung");
        assertTrue(app.checkEntryRepository().calls().stream().noneMatch(call -> call.startsWith("putRatingNote:")),
                "abgelehnte Anfragen erreichen das Repository nicht");
        assertEquals(200, login().put(commentPath(), body).statusCode());
    }

    @Test
    void commentResponseHasTheContractFormAndStateStaysIndependentOfIt() throws Exception {
        SliceHttpClient client = login();
        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(200, client.put(ratingPath(), "{\"value\":2}").statusCode());

        var commented = client.put(commentPath(), "{\"notRated\":false,\"comment\":\"  Spiegel gesprungen  \"}");

        assertEquals(200, commented.statusCode(), commented.body());
        assertEquals(json("{\"item\":{\"checkElementType\":\"" + ITEM + "\",\"unit\":\"Stück\",\"defaultQuantity\":3,\"quantity\":3,"
                + "\"reason\":null,\"ratings\":[{\"qualityElementType\":\"" + QUALITY + "\",\"value\":2,\"state\":\"RATED\","
                + "\"reason\":null,\"reasonLevel\":null,\"comment\":\"Spiegel gesprungen\"}]}}"), json(commented.body()));
        assertTrue(!commented.body().contains("databaseId") && !commented.body().contains("qualityId"));
        JsonNode structure = json(client.get(BASE + "/" + check).body());
        assertEquals(json(commented.body()).path("item"), structure.path("units").get(0).path("items").get(0));
        assertEquals(1, structure.path("summary").path("rated").asInt());
        assertEquals(1, structure.path("summary").path("recorded").asInt());
        assertEquals(0, structure.path("summary").path("missing").asInt());

        assertEquals(200, client.put(ratingPath(), "{\"value\":null}").statusCode());
        JsonNode withoutValue = json(client.get(BASE + "/" + check).body());
        JsonNode rating = withoutValue.path("units").get(0).path("items").get(0).path("ratings").get(0);
        assertEquals("MISSING", rating.path("state").asText(), "Kommentar ohne Wert gilt als fehlend");
        assertTrue(rating.path("reason").isNull());
        assertTrue(rating.path("reasonLevel").isNull());
        assertEquals("Spiegel gesprungen", rating.path("comment").asText(), "Wert leeren laesst den Kommentar stehen");
        assertEquals(0, withoutValue.path("summary").path("rated").asInt());
        assertEquals(1, withoutValue.path("summary").path("missing").asInt());
        assertEquals(1, withoutValue.path("summary").path("missingRatings").size());
        assertEquals(0, withoutValue.path("summary").path("notRatedRatings").asInt());
    }

    @Test
    void commentWithoutQuantityIsAcceptedAndTextSurvivesStateSwitches() throws Exception {
        SliceHttpClient client = login();

        var comment = client.put(commentPath(), "{\"notRated\":false,\"comment\":\"ohne Menge\"}");
        assertEquals(200, comment.statusCode(), comment.body());
        assertTrue(json(comment.body()).path("item").path("quantity").isNull());

        JsonNode notRated = json(client.put(commentPath(), "{\"notRated\":true,\"comment\":\"ohne Menge\"}").body())
                .path("item").path("ratings").get(0);
        assertEquals("REASONED", notRated.path("state").asText());
        assertEquals("RATING", notRated.path("reasonLevel").asText());
        assertEquals("ohne Menge", notRated.path("reason").asText());
        assertEquals("ohne Menge", notRated.path("comment").asText());

        JsonNode back = json(client.put(commentPath(), "{\"notRated\":false,\"comment\":\"ohne Menge\"}").body())
                .path("item").path("ratings").get(0);
        assertEquals("MISSING", back.path("state").asText());
        assertTrue(back.path("reason").isNull());
        assertEquals("ohne Menge", back.path("comment").asText());

        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(200, client.put(ratingPath(), "{\"value\":2}").statusCode());
        JsonNode rated = json(client.put(commentPath(), "{\"notRated\":true,\"comment\":\"ohne Menge\"}").body())
                .path("item").path("ratings").get(0);
        assertTrue(rated.path("value").isNull(), "nicht bewertet entfernt den Wert");
        assertEquals(200, client.put(ratingPath(), "{\"value\":1}").statusCode());
        JsonNode valueOverNotRated = json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0)
                .path("ratings").get(0);
        assertEquals("RATED", valueOverNotRated.path("state").asText());
        assertEquals("ohne Menge", valueOverNotRated.path("comment").asText(), "der Text bleibt als Kommentar erhalten");
        assertTrue(valueOverNotRated.path("reason").isNull());
    }

    @Test
    void commentErrorCodesUseRealFieldErrorForm() throws Exception {
        SliceHttpClient client = login();
        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(200, client.put(commentPath(), "{\"notRated\":false,\"comment\":\"bleibt\"}").statusCode());

        for (String requiredBody : List.of("{\"notRated\":true,\"comment\":null}", "{\"notRated\":true,\"comment\":\"   \"}",
                "{\"notRated\":true}")) {
            assertFieldError(client.put(commentPath(), requiredBody), "comment", "REASON_REQUIRED");
        }
        assertFieldError(client.put(commentPath(), "{\"notRated\":false,\"comment\":\"" + "x".repeat(501) + "\"}"),
                "comment", "REASON_TOO_LONG");
        assertFieldError(client.put(commentPath(), "{\"notRated\":true,\"comment\":\"" + "x".repeat(501) + "\"}"),
                "comment", "REASON_TOO_LONG");
        for (String invalidState : List.of("{\"comment\":\"x\"}", "{\"notRated\":null,\"comment\":\"x\"}",
                "{\"notRated\":\"true\",\"comment\":\"x\"}", "{\"notRated\":1,\"comment\":\"x\"}")) {
            assertFieldError(client.put(commentPath(), invalidState), "notRated", "NOT_RATED_REQUIRED");
        }

        JsonNode stored = json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0)
                .path("ratings").get(0);
        assertEquals("bleibt", stored.path("comment").asText(), "abgelehnte Eingaben aendern den Kommentar nicht");
        assertEquals(500, json(client.put(commentPath(), "{\"notRated\":false,\"comment\":\"" + "y".repeat(500) + "\"}").body())
                .path("item").path("ratings").get(0).path("comment").asText().length(), "genau 500 Zeichen sind zulaessig");
    }

    @Test
    void replayOfCommentWritesChangesNothing() throws Exception {
        SliceHttpClient client = login();
        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(200, client.put(ratingPath(), "{\"value\":2}").statusCode());

        var empty = client.put(commentPath(), "{\"notRated\":false,\"comment\":null}");
        assertEquals(200, empty.statusCode(), "(false, null) ohne vorhandenen Kommentar ist kein Fehler");
        assertTrue(json(empty.body()).path("item").path("ratings").get(0).path("comment").isNull());

        for (String body : List.of("{\"notRated\":false,\"comment\":\"Kommentar\"}", "{\"notRated\":true,\"comment\":\"Grund\"}",
                "{\"notRated\":false,\"comment\":null}")) {
            var first = client.put(commentPath(), body);
            JsonNode afterFirst = json(client.get(BASE + "/" + check).body());
            var replay = client.put(commentPath(), body);
            assertEquals(200, first.statusCode(), first.body());
            assertEquals(200, replay.statusCode(), replay.body());
            assertEquals(json(first.body()), json(replay.body()), body);
            assertEquals(afterFirst, json(client.get(BASE + "/" + check).body()), "Wiederholung aendert den Bestand nicht: " + body);
            assertEquals(1, json(replay.body()).path("item").path("ratings").size());
        }
    }

    @Test
    void commentOnLockedRowReturnsConflictAndHigherLevelsRemoveComments() throws Exception {
        SliceHttpClient client = login();
        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(200, client.put(ratingPath(), "{\"value\":2}").statusCode());
        assertEquals(200, client.put(commentPath(), "{\"notRated\":false,\"comment\":\"Kommentar\"}").statusCode());

        assertEquals(200, client.put(path() + "/reason", "{\"reason\":\"Merkmal nicht vorhanden\"}").statusCode());
        assertConflict(client.put(commentPath(), "{\"notRated\":false,\"comment\":\"neu\"}"), "ITEM_NOT_RATED");
        assertConflict(client.put(commentPath(), "{\"notRated\":true,\"comment\":\"neu\"}"), "ITEM_NOT_RATED");
        JsonNode underItem = json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0).path("ratings").get(0);
        assertEquals("ITEM", underItem.path("reasonLevel").asText());
        assertTrue(underItem.path("comment").isNull(), "unter dem Pruefmerkmal gibt es keinen Zeilentext");
        assertEquals(200, client.put(path() + "/reason", "{\"reason\":null}").statusCode());
        JsonNode afterRestore = json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0).path("ratings").get(0);
        assertTrue(afterRestore.path("comment").isNull(), "nach der Wiederaufnahme ist die Zeile ohne Kommentar");
        assertEquals("MISSING", afterRestore.path("state").asText());

        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(200, client.put(commentPath(), "{\"notRated\":false,\"comment\":\"Kommentar\"}").statusCode());
        assertEquals(200, client.put(unitReasonPath(), "{\"reason\":\"Objekt nicht bewertbar\"}").statusCode());
        assertConflict(client.put(commentPath(), "{\"notRated\":false,\"comment\":\"neu\"}"), "UNIT_EXCLUDED");
        assertEquals(200, client.put(unitReasonPath(), "{\"reason\":null}").statusCode());
        assertTrue(json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0).path("ratings").get(0)
                .path("comment").isNull(), "Pruefobjekt-Begruendung hat den Kommentar entfernt");
    }

    @Test
    void syntaxErrorsPrecedeStateConflicts() throws Exception {
        SliceHttpClient client = login();
        assertEquals(200, client.put(path() + "/reason", "{\"reason\":\"Merkmal nicht vorhanden\"}").statusCode());

        assertFieldError(client.put(commentPath(), "{\"notRated\":true,\"comment\":\"  \"}"), "comment", "REASON_REQUIRED");
        assertFieldError(client.put(commentPath(), "{\"comment\":\"x\"}"), "notRated", "NOT_RATED_REQUIRED");
        assertConflict(client.put(commentPath(), "{\"notRated\":true,\"comment\":\"Grund\"}"), "ITEM_NOT_RATED");
    }

    @Test
    void completedCheckReturns409OnCommentRoute() throws Exception {
        SliceHttpClient client = login();
        long writesBefore = app.checkEntryRepository().calls().stream().filter(call -> call.startsWith("putRatingNote:")).count();
        app.checkRepository().complete(new CheckScope(1, "anna"), check);

        var completed = client.put(commentPath(), "{\"notRated\":false,\"comment\":\"nach Abschluss\"}");

        assertConflict(completed, "CHECK_COMPLETED");
        assertEquals(writesBefore, app.checkEntryRepository().calls().stream().filter(call -> call.startsWith("putRatingNote:")).count(),
                "abgeschlossene Pruefung erhaelt keinen Repository-Schreibaufruf");
    }

    @Test
    void unknownCheckReturns404OnCommentRoute() throws Exception {
        SliceHttpClient client = login();
        String body = "{\"notRated\":false,\"comment\":\"x\"}";

        var missingCheck = client.put(BASE + "/" + UUID.randomUUID() + "/units/" + encode(UNIT) + "/items/" + encode(ITEM)
                + "/ratings/" + encode(QUALITY) + "/comment", body);
        assertEquals(404, missingCheck.statusCode(), missingCheck.body());
        assertEquals("CHECK_NOT_FOUND", json(missingCheck.body()).path("code").asText());
        for (String unknown : List.of(path() + "/ratings/unknown/comment",
                BASE + "/" + check + "/units/unknown/items/" + encode(ITEM) + "/ratings/" + encode(QUALITY) + "/comment",
                BASE + "/" + check + "/units/" + encode(UNIT) + "/items/unknown/ratings/" + encode(QUALITY) + "/comment")) {
            var response = client.put(unknown, body);
            assertEquals(404, response.statusCode(), response.body());
            assertEquals("CHECK_ITEM_NOT_FOUND", json(response.body()).path("code").asText());
        }
    }

    @Test
    void legacyReasonRouteStillWorks() throws Exception {
        SliceHttpClient client = login();
        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(200, client.put(ratingPath(), "{\"value\":2}").statusCode());

        JsonNode notRated = json(client.put(ratingReasonPath(), "{\"reason\":\"  alt  \"}").body()).path("item").path("ratings").get(0);
        assertEquals("REASONED", notRated.path("state").asText());
        assertEquals("RATING", notRated.path("reasonLevel").asText());
        assertEquals("alt", notRated.path("reason").asText());
        assertEquals("alt", notRated.path("comment").asText());
        assertTrue(notRated.path("value").isNull());

        assertEquals(200, client.put(ratingPath(), "{\"value\":1}").statusCode());
        assertEquals(200, client.put(commentPath(), "{\"notRated\":false,\"comment\":\"Kommentar\"}").statusCode());
        JsonNode cleared = json(client.put(ratingReasonPath(), "{\"reason\":null}").body()).path("item").path("ratings").get(0);
        assertEquals("RATED", cleared.path("state").asText(), "der Alias entfernt nur den Text, nie den Wert");
        assertTrue(cleared.path("comment").isNull(), "Alias mit null: Begruendung entfaellt, der Text wird nicht erhalten");
        assertTrue(cleared.path("reason").isNull());

        assertFieldError(client.put(ratingReasonPath(), "{\"reason\":\"   \"}"), "reason", "REASON_REQUIRED");
        assertFieldError(client.put(ratingReasonPath(), "{\"reason\":\"" + "x".repeat(501) + "\"}"), "reason", "REASON_TOO_LONG");
    }

    @Test
    void structureListsCommentSeparatelyFromReason() throws Exception {
        SliceHttpClient client = login();
        app.releaseRequiredRatingSource().setSnapshot(1, check, new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit(UNIT, "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", ITEM, "Stück", 5)),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", ITEM, QUALITY),
                        new RequiredRatingSource.QualityElement("Sanitär", ITEM, "gereinigt"),
                        new RequiredRatingSource.QualityElement("Sanitär", ITEM, "trocken")),
                List.of(new RequiredRatingSource.CheckElement(UNIT, ITEM, new BigDecimal("3")))));
        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(200, client.put(ratingPath(), "{\"value\":2}").statusCode());
        assertEquals(200, client.put(commentPath(), "{\"notRated\":false,\"comment\":\"Kommentar\"}").statusCode());
        assertEquals(200, client.put(path() + "/ratings/" + encode("gereinigt") + "/comment",
                "{\"notRated\":true,\"comment\":\"Begruendung\"}").statusCode());

        JsonNode ratings = json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0).path("ratings");
        assertEquals(3, ratings.size());
        assertEquals("Kommentar", ratings.get(0).path("comment").asText());
        assertTrue(ratings.get(0).path("reason").isNull(), "ein Kommentar ist keine wirksame Begruendung");
        assertEquals("Begruendung", ratings.get(1).path("comment").asText());
        assertEquals("Begruendung", ratings.get(1).path("reason").asText());
        assertEquals("RATING", ratings.get(1).path("reasonLevel").asText());
        assertTrue(ratings.get(2).path("comment").isNull());
        for (JsonNode rating : ratings) assertTrue(rating.has("comment"), "Feld comment ist immer vorhanden");

        assertEquals(200, client.put(path() + "/reason", "{\"reason\":\"Merkmal nicht vorhanden\"}").statusCode());
        for (JsonNode rating : json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0).path("ratings")) {
            assertEquals("ITEM", rating.path("reasonLevel").asText());
            assertTrue(rating.path("comment").isNull());
        }
    }

    private static void assertFieldError(java.net.http.HttpResponse<String> response, String field, String code) throws Exception {
        assertEquals(422, response.statusCode(), response.body());
        JsonNode problem = json(response.body());
        assertEquals("about:blank", problem.path("type").asText());
        assertEquals(422, problem.path("status").asInt());
        assertEquals("VALIDATION_FAILED", problem.path("code").asText());
        assertTrue(problem.path("requestId").asText().matches("[0-9a-f]{8}"), problem.toString());
        assertEquals(1, problem.path("fieldErrors").size(), problem.toString());
        assertEquals(field, problem.path("fieldErrors").get(0).path("field").asText());
        assertEquals(code, problem.path("fieldErrors").get(0).path("code").asText());
    }

    private static void assertItemNotRated(java.net.http.HttpResponse<String> response) throws Exception {
        assertConflict(response, "ITEM_NOT_RATED");
    }

    private static void assertConflict(java.net.http.HttpResponse<String> response, String code) throws Exception {
        assertEquals(409, response.statusCode(), response.body());
        JsonNode problem = json(response.body());
        assertEquals("about:blank", problem.path("type").asText());
        assertEquals(409, problem.path("status").asInt());
        assertEquals(code, problem.path("code").asText());
        assertTrue(problem.path("requestId").asText().matches("[0-9a-f]{8}"), problem.toString());
        assertEquals(Set.of("type", "status", "code", "requestId"), java.util.stream.StreamSupport
                .stream(java.util.Spliterators.spliteratorUnknownSize(problem.fieldNames(), 0), false)
                .collect(java.util.stream.Collectors.toSet()));
    }

    @Test
    void getReturnsUnitsInNaturalOrderRatherThanCreationOrder() throws Exception {
        app.releaseRequiredRatingSource().setSnapshot(1, check, new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit("WC 10", "Sanitär"), new RequiredRatingSource.Unit("WC 2", "Sanitär"),
                        new RequiredRatingSource.Unit("Flur", "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", ITEM, "Stück", 5)),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", ITEM, QUALITY)),
                List.of()));

        var response = login().get(BASE + "/" + check);

        assertEquals(200, response.statusCode(), response.body());
        JsonNode structure = json(response.body());
        assertEquals(List.of("Flur", "WC 2", "WC 10"),
                java.util.stream.StreamSupport.stream(structure.path("units").spliterator(), false)
                        .map(unit -> unit.path("name").asText()).toList());
    }

    @Test
    void invalidValueReturnsFieldErrorAndNamesAreEncodedPathSegments() throws Exception {
        SliceHttpClient client = login();
        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        var above = client.put(ratingPath(), "{\"value\":4}");
        assertEquals(422, above.statusCode(), above.body());
        JsonNode problem = json(above.body());
        assertEquals("VALIDATION_FAILED", problem.path("code").asText());
        assertEquals("value", problem.path("fieldErrors").get(0).path("field").asText());
        assertEquals("VALUE_ABOVE_QUANTITY", problem.path("fieldErrors").get(0).path("code").asText());
    }

    @Test
    void bulkReasonAndQuantityWritesValidateAtomicallyAndMapFieldErrors() throws Exception {
        SliceHttpClient client = login();
        app.releaseRequiredRatingSource().setSnapshot(1, check, new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit(UNIT, "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", ITEM, "Stück", 5)),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", ITEM, QUALITY),
                        new RequiredRatingSource.QualityElement("Sanitär", ITEM, "gereinigt")),
                List.of(new RequiredRatingSource.CheckElement(UNIT, ITEM, new BigDecimal("3")))));
        var noQuantity = client.put(path() + "/ratings", "{\"values\":{\"bestückt\":1}}");
        assertEquals(422, noQuantity.statusCode());
        assertEquals("QUANTITY_REQUIRED", json(noQuantity.body()).path("fieldErrors").get(0).path("code").asText());
        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        var tooPrecise = client.put(quantityPath(), "{\"quantity\":1.0000001}");
        assertEquals(422, tooPrecise.statusCode());
        assertEquals("TOO_MANY_DECIMALS", json(tooPrecise.body()).path("fieldErrors").get(0).path("code").asText());
        var tooLarge = client.put(quantityPath(), "{\"quantity\":1000001}");
        assertEquals(422, tooLarge.statusCode());
        assertEquals("QUANTITY_TOO_LARGE", json(tooLarge.body()).path("fieldErrors").get(0).path("code").asText());

        String ratingsPath = path() + "/ratings";
        assertEquals(200, client.put(ratingsPath, "{\"values\":{\"bestückt\":2,\"gereinigt\":1}}").statusCode());
        var atomicFailure = client.put(ratingsPath, "{\"values\":{\"bestückt\":1,\"gereinigt\":4}}");
        assertEquals(422, atomicFailure.statusCode());
        assertEquals("VALUE_ABOVE_QUANTITY", json(atomicFailure.body()).path("fieldErrors").get(0).path("code").asText());
        JsonNode afterFailure = json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0);
        assertEquals("2", afterFailure.path("ratings").get(0).path("value").asText(),
                "ungültiges Sammel-PUT speichert keinen vorherigen Wert");
        assertEquals("1", afterFailure.path("ratings").get(1).path("value").asText());

        assertEquals(200, client.put(path() + "/reason", "{\"reason\":\"nicht vorhanden\"}").statusCode());
        assertEquals("nicht vorhanden", json(client.get(BASE + "/" + check).body()).path("units").get(0)
                .path("items").get(0).path("reason").asText());
        assertEquals(200, client.put(path() + "/reason", "{\"reason\":null}").statusCode());

        assertEquals(200, client.put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(200, client.put(ratingPath(), "{\"value\":2}").statusCode());
        var belowRatings = client.put(quantityPath(), "{\"quantity\":1}");
        assertEquals(422, belowRatings.statusCode());
        assertEquals("QUANTITY_BELOW_VALUES", json(belowRatings.body()).path("fieldErrors").get(0).path("code").asText());
        var zeroQuantity = client.put(quantityPath(), "{\"quantity\":0}");
        assertEquals(422, zeroQuantity.statusCode());
        JsonNode zeroProblem = json(zeroQuantity.body());
        assertEquals("VALIDATION_FAILED", zeroProblem.path("code").asText());
        assertEquals("quantity", zeroProblem.path("fieldErrors").get(0).path("field").asText());
        assertEquals("QUANTITY_MUST_BE_POSITIVE", zeroProblem.path("fieldErrors").get(0).path("code").asText());
        var negativeQuantity = client.put(quantityPath(), "{\"quantity\":-1}");
        assertEquals(422, negativeQuantity.statusCode());
        assertEquals("QUANTITY_NEGATIVE", json(negativeQuantity.body()).path("fieldErrors").get(0).path("code").asText());
    }

    @Test
    void writeRequiresMembershipAndRejectsAdministratorAndForeignOwner() {
        SliceHttpClient anonymous = new SliceHttpClient(app.httpPort());
        assertEquals(401, anonymous.get(BASE).statusCode());
        assertEquals(403, loginAs("security_admin").put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(201, loginAs("ben").put(BASE + "/" + UUID.randomUUID(), "{\"profile\":\"Profil\"}").statusCode());
        assertEquals(404, loginAs("ben").put(quantityPath(), "{\"quantity\":3}").statusCode());
    }

    @Test
    void quantityRouteStillRequiresMembershipOwnershipAndCsrf() {
        SliceHttpClient inspector = login();
        assertEquals(403, inspector.putWithoutCsrf(quantityPath(), "{\"quantity\":4}").statusCode());
        assertEquals(403, loginAs("security_admin").put(quantityPath(), "{\"quantity\":4}").statusCode());
        assertEquals(201, loginAs("ben").put(BASE + "/" + UUID.randomUUID(), "{\"profile\":\"Profil\"}").statusCode());
        assertEquals(404, loginAs("ben").put(quantityPath(), "{\"quantity\":4}").statusCode(), "fremde Pruefung");
        app.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.INSPECTOR));
        assertEquals(404, inspector.put(quantityPath(), "{\"quantity\":4}").statusCode(), "Mitgliedschaft entzogen");

        assertTrue(app.checkEntryRepository().calls().stream().noneMatch(call -> call.startsWith("followUp:")),
                app.checkEntryRepository().calls().toString());
        assertTrue(app.releaseRequiredRatingSource().draftRow(1, UNIT, ITEM).isEmpty(), "nichts nachgefuehrt");
    }

    @Test
    void olderReleaseCheckGetsCurrentDefaultAndWritesToDraft() throws Exception {
        SliceHttpClient client = login();
        UUID newer = UUID.randomUUID();
        assertEquals(201, client.put(BASE + "/" + newer, "{\"profile\":\"Profil\"}").statusCode());
        app.releaseRequiredRatingSource().setSnapshot(1, newer, app.releaseRequiredRatingSource().load(1, check, "anna"));
        app.releaseRequiredRatingSource().setDraftDefault(1, UNIT, ITEM, new BigDecimal("8"));

        assertEquals("8", firstItem(client, check).path("defaultQuantity").asText(), "eingefrorener Stand 3, Entwurf 8: Entwurf gilt");

        var written = client.put(quantityPath(), "{\"quantity\":5}");
        assertEquals(200, written.statusCode(), written.body());
        assertEquals("5", json(written.body()).path("item").path("defaultQuantity").asText());
        assertEquals("5", app.releaseRequiredRatingSource().draftRow(1, UNIT, ITEM).orElseThrow().quantity().toPlainString());
        assertEquals("5", firstItem(client, newer).path("defaultQuantity").asText(), "die andere Pruefung sieht die Standardmenge sofort");
        assertEquals("5", firstItem(client, check).path("quantity").asText(), "die gespeicherte Menge der Pruefung bleibt");
    }

    @Test
    void replayOfQuantityChangesNothing() throws Exception {
        SliceHttpClient client = login();
        app.releaseRequiredRatingSource().setDraftDefault(1, UNIT, ITEM, new BigDecimal("3"));

        var first = client.put(quantityPath(), "{\"quantity\":4}");
        var second = client.put(quantityPath(), "{\"quantity\":4}");

        assertEquals(200, first.statusCode());
        assertEquals(200, second.statusCode());
        assertEquals(json(first.body()), json(second.body()));
        assertEquals("4", app.releaseRequiredRatingSource().draftRow(1, UNIT, ITEM).orElseThrow().quantity().toPlainString());
        assertEquals("manager", app.releaseRequiredRatingSource().draftRow(1, UNIT, ITEM).orElseThrow().createdBy(),
                "Wiederholen aendert Ersteller und Markierung nicht");
    }

    @Test
    void quantityOfCheckWithDeletedElementSucceeds() throws Exception {
        SliceHttpClient client = login();
        app.releaseRequiredRatingSource().markDraftParentGone(1, UNIT, ITEM);

        var response = client.put(quantityPath(), "{\"quantity\":4}");

        assertEquals(200, response.statusCode(), response.body());
        assertEquals("4", json(response.body()).path("item").path("quantity").asText());
        assertEquals("3", json(response.body()).path("item").path("defaultQuantity").asText(), "Rueckfall auf den eingefrorenen Wert");
        assertTrue(app.releaseRequiredRatingSource().draftRow(1, UNIT, ITEM).isEmpty(), "nirgends entsteht ein Pruefmerkmal");
    }

    private static JsonNode firstItem(SliceHttpClient client, UUID checkId) throws Exception {
        return json(client.get(BASE + "/" + checkId).body()).path("units").get(0).path("items").get(0);
    }
    private String quantityPath() { return path() + "/quantity"; }
    private String ratingPath() { return path() + "/ratings/" + encode(QUALITY); }
    private String ratingReasonPath() { return ratingPath() + "/reason"; }
    private String commentPath() { return ratingPath() + "/comment"; }
    private String unitReasonPath() { return BASE + "/" + check + "/units/" + encode(UNIT) + "/reason"; }
    private String path() { return BASE + "/" + check + "/units/" + encode(UNIT) + "/items/" + encode(ITEM); }
    private static String encode(String segment) {
        return java.net.URLEncoder.encode(segment, java.nio.charset.StandardCharsets.UTF_8).replace("+", "%20");
    }
    private static SliceHttpClient login() {
        return loginAs("anna");
    }
    private static SliceHttpClient loginAs(String username) {
        SliceHttpClient client = new SliceHttpClient(app.httpPort());
        assertEquals(200, client.login(username).statusCode());
        return client;
    }
    private static JsonNode json(String body) throws Exception { return JSON.readTree(body); }
}
