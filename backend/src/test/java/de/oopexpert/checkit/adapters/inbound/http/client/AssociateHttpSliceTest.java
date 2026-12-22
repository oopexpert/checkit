package de.oopexpert.checkit.adapters.inbound.http.client;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.FakeClientAssignment;
import de.oopexpert.checkit.FakeClientRepository;
import de.oopexpert.checkit.adapters.outbound.security.FakeClientAccess;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.support.SliceHttpClient;
import de.oopexpert.checkit.support.TestApplication;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("server")
class AssociateHttpSliceTest {
    private static TestApplication application;
    private static FakeClientRepository clients;
    private static FakeClientAssignment assignments;
    private static FakeClientAccess access;

    @BeforeAll static void startSlice() {
        application = TestApplication.slice();
        clients = application.clientRepository();
        assignments = application.clientAssignment();
        access = application.fakeClientAccess();
    }

    @AfterAll static void stopSlice() { application.close(); }

    @BeforeEach void resetState() {
        clients.reset();
        assignments.reset();
        access.reset();
        clients.create("Acme", ClientName.lookupKey("Acme"), "security_admin");
        assignments.setUsernames(List.of("zebra", "anna", "existing", "manager", "security_admin", "tech"));
        assignments.setTechnicalUsernames(List.of("tech"));
        assignments.setAdministrators(Set.of("security_admin"));
        assignments.setManagers(1, List.of("manager"));
        assignments.setAssociates(1, List.of("existing"));
        assignments.setAdministrators(Set.of("security_admin", "password-change-required-admin"));
    }

    @Test
    void administratorGetsSortedNamesAndCandidatesWithoutIdsOrAssignments() throws Exception {
        SliceHttpClient administrator = login("security_admin");
        assertProblem(administrator.get("/api/clients/Missing/associates"), 404, "CLIENT_NOT_FOUND");
        assertProblem(administrator.get("/api/clients/Missing/associate-candidates"), 404, "CLIENT_NOT_FOUND");

        HttpResponse<String> list = administrator.get("/api/clients/Acme/associates");
        assertEquals(200, list.statusCode(), list.body());
        var listed = json(list.body());
        assertEquals("Acme", listed.path("client").path("name").asText());
        assertEquals(List.of("existing"), listed.path("associates").findValuesAsText("username"));
        assertFalse(list.body().contains("\"id\"") || list.body().contains("ROLE_") || list.body().contains("RIGHT_"));

        assignments.setAssociates(1, List.of("zebra", "Ähre", "anna", "manager"));
        HttpResponse<String> populated = administrator.get("/api/clients/Acme/associates");
        assertEquals(List.of("ähre", "anna", "zebra"), json(populated.body()).path("associates").findValuesAsText("username"));
        assignments.setAssociates(1, List.of("existing"));

        HttpResponse<String> candidates = administrator.get("/api/clients/Acme/associate-candidates");
        assertEquals(200, candidates.statusCode(), candidates.body());
        assertTrue(candidates.body().contains("anna"));
        assertTrue(candidates.body().contains("zebra"));
        assertFalse(candidates.body().contains("existing") || candidates.body().contains("manager")
                || candidates.body().contains("security_admin") || candidates.body().contains("tech"));
    }

    @Test
    void assignmentReturnsNormalizedUsernameAndStableFieldErrors() {
        SliceHttpClient administrator = login("security_admin");
        assignments.setUsernames(List.of("zebra", "anna", "existing", "manager", "security_admin", "tech", "associate-user"));
        HttpResponse<String> created = administrator.post("/api/clients/Acme/associates", "{\"username\":\" ANNA \"}");
        assertEquals(201, created.statusCode(), created.body());
        assertEquals("{\"username\":\"anna\"}", created.body());
        assertFalse(created.body().contains("id") || created.body().contains("role"));
        assertTrue(administrator.get("/api/clients/Acme/associates").body().contains("anna"));

        HttpResponse<String> required = administrator.post("/api/clients/Acme/associates", "{}");
        assertProblem(required, 422, "VALIDATION_FAILED");
        assertTrue(required.body().contains("USERNAME_REQUIRED") && required.body().contains("\"field\":\"username\""));
        HttpResponse<String> unknown = administrator.post("/api/clients/Acme/associates", "{\"username\":\"unknown\"}");
        assertProblem(unknown, 422, "USERNAME_UNKNOWN");
        assertTrue(unknown.body().contains("\"field\":\"username\""), unknown.body());
        assertProblem(administrator.post("/api/clients/Acme/associates", "{\"username\":\"tech\"}"),
                422, "USERNAME_UNKNOWN");
        HttpResponse<String> adminConflict = administrator.post("/api/clients/Acme/associates", "{\"username\":\"security_admin\"}");
        assertProblem(adminConflict, 409, "ADMINISTRATOR_CANNOT_ASSOCIATE");
        assertTrue(adminConflict.body().contains("\"field\":\"username\""), adminConflict.body());
        HttpResponse<String> managerConflict = administrator.post("/api/clients/Acme/associates", "{\"username\":\"manager\"}");
        assertProblem(managerConflict, 409, "ASSOCIATE_VIA_MANAGER");
        assertTrue(managerConflict.body().contains("\"field\":\"username\""), managerConflict.body());
        assertProblem(administrator.post("/api/clients/Acme/associates", "{\"username\":\"existing\"}"),
                409, "ASSIGNMENT_ALREADY_EXISTS");

        assignments.setAssociates(1, List.of("anna", "existing", "zebra"));
        assignments.setExplicitInspectors(1, List.of("anna"));
        HttpResponse<String> cascaded = administrator.delete("/api/clients/Acme/associates/anna");
        assertEquals(204, cascaded.statusCode(), cascaded.body());
        assertFalse(administrator.get("/api/clients/Acme/associates").body().contains("anna"));
        assignments.setAssociates(1, List.of("existing", "zebra"));
        assertEquals(204, administrator.delete("/api/clients/Acme/associates/zebra").statusCode());
        assertProblem(administrator.delete("/api/clients/Acme/associates/absent"), 404, "ASSIGNMENT_NOT_FOUND");
        assertProblem(administrator.delete("/api/clients/Missing/associates/absent"), 404, "CLIENT_NOT_FOUND");
        assertProblem(administrator.delete("/api/clients/Acme/associates/manager"), 409, "ASSOCIATE_VIA_MANAGER");
    }

    @Test
    void routesRequireSessionAndAdministratorBeforeLookupAndBodyParsing() {
        clients.startRecordingLookups();
        assignments.clearCalls();
        access.clearCalls();
        SliceHttpClient anonymous = new SliceHttpClient(application.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.get("/api/clients/missing/associates").statusCode());
        assertEquals(401, anonymous.get("/api/clients/missing/associate-candidates").statusCode());
        assertEquals(401, anonymous.post("/api/clients/missing/associates", "not-json").statusCode());

        for (String username : List.of("ordinary-user", "inspector", "foreign-manager", "associate-user")) {
            if (username.equals("associate-user")) {
                assignments.addUsername(username);
                assignments.setAssociates(2, List.of("associate-user"));
            }
            if (username.equals("inspector")) access.setClientRoles(java.util.Map.of(2L,
                    de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR));
            if (username.equals("foreign-manager")) access.setClientRoles(java.util.Map.of(2L,
                    de.oopexpert.checkit.domain.client.ClientRole.MANAGER));
            if (username.equals("associate-user")) access.setClientRoles(java.util.Map.of(2L,
                    de.oopexpert.checkit.domain.client.ClientRole.ASSOCIATE));
            SliceHttpClient nonAdministrator = login(username);
            assertForbidden(nonAdministrator.get("/api/clients/missing/associates"));
            assertForbidden(nonAdministrator.get("/api/clients/missing/associate-candidates"));
            assertForbidden(nonAdministrator.post("/api/clients/missing/associates", "not-json"));
            assertForbidden(nonAdministrator.delete("/api/clients/missing/associates/associate-user"));
        }
        assignments.clearCalls();
        access.clearCalls();
        clients.clearCalls();
        SliceHttpClient forced = login("password-change-required-admin");
        assertProblem(forced.get("/api/clients/Acme/associates"), 403, "PASSWORD_CHANGE_REQUIRED");
        assertTrue(clients.calls().isEmpty(), clients.calls().toString());
        assertTrue(access.calls().isEmpty(), access.calls().toString());
        assertTrue(assignments.calls().isEmpty(), assignments.calls().toString());
        clients.stopRecordingLookups();
    }

    @Test
    void deleteRequiresSessionAndAdministratorBeforeLookup() {
        clients.startRecordingLookups();
        assignments.clearCalls();
        access.clearCalls();
        SliceHttpClient anonymous = new SliceHttpClient(application.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.delete("/api/clients/missing/associates/anna").statusCode());
        for (String username : List.of("ordinary-user", "inspector", "foreign-manager", "associate-user")) {
            if (username.equals("associate-user")) assignments.addUsername(username);
            if (username.equals("inspector")) access.setClientRoles(java.util.Map.of(2L,
                    de.oopexpert.checkit.domain.client.ClientRole.INSPECTOR));
            if (username.equals("foreign-manager")) access.setClientRoles(java.util.Map.of(2L,
                    de.oopexpert.checkit.domain.client.ClientRole.MANAGER));
            if (username.equals("associate-user")) access.setClientRoles(java.util.Map.of(3L,
                    de.oopexpert.checkit.domain.client.ClientRole.ASSOCIATE));
            assertForbidden(login(username).delete("/api/clients/missing/associates/anna"));
        }
        assertTrue(clients.calls().isEmpty());
        assertTrue(assignments.calls().isEmpty());
        assertTrue(access.calls().isEmpty());
        clients.stopRecordingLookups();
    }

    @Test
    void postRequiresCsrfAndAuthoritySetupFailureIs503() {
        SliceHttpClient administrator = login("security_admin");
        assertProblem(administrator.postWithoutCsrf("/api/clients/Acme/associates", "{\"username\":\"anna\"}"),
                403, "CSRF_INVALID");
        assertProblem(administrator.postWithCsrf("/api/clients/Acme/associates", "{\"username\":\"anna\"}", "wrong"),
                403, "CSRF_INVALID");

        assignments.setAssociates(1, List.of("anna", "zebra"));
        assignments.setExplicitInspectors(1, List.of("anna"));

        access.setAuthoritiesAvailable(false);
        assertProblem(administrator.post("/api/clients/Acme/associates", "{\"username\":\"anna\"}"),
                503, "RIGHTS_SETUP_UNAVAILABLE");
        access.setAuthoritiesAvailable(true);
        assignments.setAssociates(1, List.of("anna", "zebra"));
        assignments.setExplicitInspectors(1, List.of("anna"));
        assignments.failNext("revoke_associate_before_associate_revoke", new IllegalStateException("injected"));
        assertProblem(administrator.delete("/api/clients/Acme/associates/anna"), 503, "ASSIGNMENT_INCOMPLETE");
        assertTrue(assignments.associates(1).contains("anna"));
        assertFalse(assignments.inspectors(1).contains("anna"));
        assertEquals(204, administrator.delete("/api/clients/Acme/associates/anna").statusCode());
    }

    @Test
    void deleteRequiresCsrfAndMissingCsrfIsForbidden() {
        SliceHttpClient administrator = login("security_admin");
        assertProblem(administrator.deleteWithoutCsrf("/api/clients/Acme/associates/anna"), 403, "CSRF_INVALID");
        assertProblem(administrator.deleteWithCsrf("/api/clients/Acme/associates/anna", "wrong"),
                403, "CSRF_INVALID");
    }

    private static SliceHttpClient login(String username) {
        SliceHttpClient client = new SliceHttpClient(application.httpPort());
        assertEquals(200, client.login(username).statusCode());
        return client;
    }

    private static void assertForbidden(HttpResponse<String> response) {
        assertProblem(response, 403, "FORBIDDEN");
    }

    private static void assertProblem(HttpResponse<String> response, int status, String code) {
        assertEquals(status, response.statusCode(), response.body());
        assertTrue(response.body().contains("\"type\":\"about:blank\"")
                && response.body().contains("\"status\":" + status)
                && response.body().contains("\"code\":\"" + code + "\"")
                && response.body().matches("(?s).*\\\"requestId\\\":\\\"[0-9a-f]{8}\\\".*"), response.body());
    }

    private static com.fasterxml.jackson.databind.JsonNode json(String body) {
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().readTree(body);
        } catch (com.fasterxml.jackson.core.JsonProcessingException failure) {
            throw new AssertionError("Expected API JSON response", failure);
        }
    }
}
