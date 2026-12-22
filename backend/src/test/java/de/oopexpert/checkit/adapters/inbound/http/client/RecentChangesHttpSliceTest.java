package de.oopexpert.checkit.adapters.inbound.http.client;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import de.oopexpert.checkit.domain.client.RecentChange;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.support.SliceHttpClient;
import de.oopexpert.checkit.support.TestApplication;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("server")
class RecentChangesHttpSliceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static TestApplication application;
    private static long clientId;

    @BeforeAll static void startSlice() { application = TestApplication.slice(); }
    @AfterAll static void stopSlice() { application.close(); }

    @BeforeEach void resetState() {
        application.clientRepository().reset();
        clientId = application.clientRepository().create("Recent Client", "recent client", "security_admin").id();
        application.fakeClientAccess().reset();
        application.recentChangesRepository().setRows(List.of());
    }

    @Test
    void returnsItemsWithExactPublicFieldsAndNoIdentifiers() throws Exception {
        application.fakeClientAccess().setClientRoles(Map.of(clientId, ClientRole.MANAGER));
        application.recentChangesRepository().setRows(List.of(new RecentChange("CATEGORY", 901, clientId,
                "Floor", "Recent Client", Instant.parse("2026-12-08T12:34:56Z"),
                Instant.parse("2026-12-01T10:00:00Z"), "anna")));

        var response = login("recent-manager").get(RecentChangesController.PATH);
        assertEquals(200, response.statusCode(), response.body());
        var root = JSON.readTree(response.body());
        assertEquals(1, root.get("items").size());
        var item = root.get("items").get(0);
        var fields = new java.util.ArrayList<String>();
        item.fieldNames().forEachRemaining(fields::add);
        assertEquals(List.of("kind", "name", "clientName", "updatedAt", "updatedBy"), fields);
        assertEquals("CATEGORY", item.get("kind").asText());
        assertEquals("Floor", item.get("name").asText());
        assertEquals("Recent Client", item.get("clientName").asText());
        assertEquals("2026-12-08T12:34:56Z", item.get("updatedAt").asText());
        assertEquals("anna", item.get("updatedBy").asText());
        assertFalse(response.body().contains("901"));
    }

    @Test
    void anonymousAdministratorPasswordChangeAndInspectorBoundaries() {
        application.fakeClientAccess().setClientRoles(Map.of(clientId, ClientRole.MANAGER));
        application.recentChangesRepository().setRows(List.of(new RecentChange("CATEGORY", 902, clientId,
                "Existing", "Recent Client", Instant.parse("2026-12-08T12:00:00Z"),
                Instant.parse("2026-12-01T10:00:00Z"), "anna")));

        assertEquals(401, new SliceHttpClient(application.httpPort()).get(RecentChangesController.PATH).statusCode());
        var administrator = login("security_admin").get(RecentChangesController.PATH);
        assertEquals(403, administrator.statusCode(), administrator.body());
        assertTrue(administrator.body().contains("FORBIDDEN"), administrator.body());

        application.fakeClientAccess().setClientRoles(Map.of(clientId, ClientRole.INSPECTOR));
        assertEquals("{\"items\":[]}", login("recent-inspector").get(RecentChangesController.PATH).body());

        var passwordRequired = login("password-change-required-admin").get(RecentChangesController.PATH);
        assertEquals(403, passwordRequired.statusCode(), passwordRequired.body());
        assertTrue(passwordRequired.body().contains("PASSWORD_CHANGE_REQUIRED"), passwordRequired.body());
    }

    private static SliceHttpClient login(String username) {
        SliceHttpClient client = new SliceHttpClient(application.httpPort());
        assertEquals(200, client.login(username).statusCode());
        return client;
    }
}
