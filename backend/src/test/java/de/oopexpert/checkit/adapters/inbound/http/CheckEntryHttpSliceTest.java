package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.CheckProfileName;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.ClientRole;
import de.oopexpert.checkit.domain.ProfileRelease;
import de.oopexpert.checkit.domain.RequiredRatingSource;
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
        app.clientAssignment().setUsernames(List.of("anna", "security_admin"));
        app.clientAssignment().setAdministrators(Set.of("security_admin"));
        app.checkProfileRepository().create(1, "Profil", "manager");
        app.profileReleaseRepository().setCurrent(1, 1, new ProfileRelease(1, Instant.EPOCH, "manager"));
        app.profileReleaseRepository().setHasRequiredRatings(1, 1, true);
        check = UUID.randomUUID();
        assertEquals(201, login().put(BASE + "/" + check, "{\"profile\":\"Profil\"}").statusCode());
        app.releaseRequiredRatingSource().setSnapshot(1, check, new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit(UNIT, "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", ITEM, "Stück")),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", ITEM, QUALITY)),
                List.of(new RequiredRatingSource.CheckElement(UNIT, ITEM, new BigDecimal("3")))));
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

        var clear = client.put(ratingPath(), "{\"value\":null}");
        assertEquals(200, clear.statusCode(), clear.body());
        assertTrue(json(client.get(BASE + "/" + check).body()).path("units").get(0).path("items").get(0)
                .path("ratings").get(0).path("value").isNull());
    }

    @Test
    void getReturnsUnitsInNaturalOrderRatherThanCreationOrder() throws Exception {
        app.releaseRequiredRatingSource().setSnapshot(1, check, new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit("WC 10", "Sanitär"), new RequiredRatingSource.Unit("WC 2", "Sanitär"),
                        new RequiredRatingSource.Unit("Flur", "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", ITEM, "Stück")),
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
                List.of(new RequiredRatingSource.Assignment("Sanitär", ITEM, "Stück")),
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

        assertEquals(200, client.put(ratingPath(), "{\"value\":2}").statusCode());
        var belowRatings = client.put(quantityPath(), "{\"quantity\":1}");
        assertEquals(422, belowRatings.statusCode());
        assertEquals("QUANTITY_BELOW_VALUES", json(belowRatings.body()).path("fieldErrors").get(0).path("code").asText());
        var positiveAtZero = client.put(quantityPath(), "{\"quantity\":0}");
        assertEquals(422, positiveAtZero.statusCode());
        assertEquals("QUANTITY_BELOW_VALUES", json(positiveAtZero.body()).path("fieldErrors").get(0).path("code").asText());
    }

    @Test
    void writeRequiresMembershipAndRejectsAdministratorAndForeignOwner() {
        SliceHttpClient anonymous = new SliceHttpClient(app.httpPort());
        assertEquals(401, anonymous.get(BASE).statusCode());
        assertEquals(403, loginAs("security_admin").put(quantityPath(), "{\"quantity\":3}").statusCode());
        assertEquals(201, loginAs("ben").put(BASE + "/" + UUID.randomUUID(), "{\"profile\":\"Profil\"}").statusCode());
        assertEquals(404, loginAs("ben").put(quantityPath(), "{\"quantity\":3}").statusCode());
    }

    private String quantityPath() { return path() + "/quantity"; }
    private String ratingPath() { return path() + "/ratings/" + encode(QUALITY); }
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
