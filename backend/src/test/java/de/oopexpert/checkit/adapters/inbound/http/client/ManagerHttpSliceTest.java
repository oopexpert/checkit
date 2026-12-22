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
class ManagerHttpSliceTest {
    private static TestApplication application;
    private static FakeClientRepository clients;
    private static FakeClientAssignment assignments;
    private static FakeClientAccess access;

    @BeforeAll static void startSlice() {
        application = TestApplication.slice();
        assertTrue(application.registeredRoutes().toString().contains("/api/clients/{client}/managers"),
                application.registeredRoutes().toString());
        assertTrue(application.registeredRoutes().contains("GET /api/clients/{client}/manager-candidates"),
                application.registeredRoutes().toString());
        assertTrue(application.registeredRoutes().contains("POST /api/clients/{client}/managers"),
                application.registeredRoutes().toString());
        assertTrue(application.registeredRoutes().contains("DELETE /api/clients/{client}/managers/{username}"),
                application.registeredRoutes().toString());
        clients = application.clientRepository();
        assignments = application.clientAssignment();
        access = application.fakeClientAccess();
    }

    @AfterAll static void stopSlice() { application.close(); }

    @BeforeEach void resetState() {
        clients.reset(); assignments.reset(); access.reset();
        clients.create("Acme", ClientName.lookupKey("Acme"), "security_admin");
        assignments.setUsernames(List.of("zebra", "anna", "security_admin", "tech"));
        assignments.setTechnicalUsernames(List.of("tech"));
        assignments.setAdministrators(Set.of("security_admin"));
    }

    @Test void allRoutesRequireSessionAndNonAdministratorsAreRejectedBeforeClientLookupOrBodyParsing() {
        SliceHttpClient anonymous = new SliceHttpClient(application.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.get("/api/clients/missing/managers").statusCode());
        assertEquals(401, anonymous.get("/api/clients/missing/manager-candidates").statusCode());
        HttpResponse<String> anonymousPost = anonymous.post("/api/clients/missing/managers", "not-json");
        assertEquals(401, anonymousPost.statusCode(), anonymousPost.body());
        assertEquals(401, anonymous.delete("/api/clients/missing/managers/anna").statusCode());

        for (String username : List.of("ordinary-user", "inspector", "foreign-manager")) {
            if (username.equals("inspector") || username.equals("foreign-manager")) assignments.addUsername(username);
            SliceHttpClient nonAdministrator = login(username);
            assertForbidden(nonAdministrator.get("/api/clients/missing/managers"));
            assertForbidden(nonAdministrator.get("/api/clients/missing/manager-candidates"));
            assertForbidden(nonAdministrator.post("/api/clients/missing/managers", "not-json"));
            assertForbidden(nonAdministrator.delete("/api/clients/missing/managers/anna"));
        }
        SliceHttpClient forcedPasswordChange = login("password-change-required-admin");
        assertProblem(forcedPasswordChange.get("/api/clients/missing/managers"), 403, "PASSWORD_CHANGE_REQUIRED");
        assertTrue(clients.findAll().size() == 1);
    }

    @Test void administratorRoutesReturnExpectedViewsAndAssignmentValidation() {
        SliceHttpClient administrator = login("security_admin");
        String base = "/api/clients/Acme";
        HttpResponse<String> missing = administrator.get("/api/clients/Missing/managers");
        assertProblem(missing, 404, "CLIENT_NOT_FOUND");
        assertProblem(administrator.get("/api/clients/Missing/manager-candidates"), 404, "CLIENT_NOT_FOUND");
        assertProblem(administrator.delete("/api/clients/Missing/managers/anna"), 404, "CLIENT_NOT_FOUND");
        assertProblem(administrator.delete("/api/clients/Acme/managers/unregistered"), 404, "ASSIGNMENT_NOT_FOUND");

        HttpResponse<String> emptyList = administrator.get(base + "/managers");
        assertEquals(200, emptyList.statusCode(), emptyList.body());
        assertTrue(emptyList.body().contains("\"client\":{\"name\":\"Acme\"}"));
        assertTrue(emptyList.body().contains("\"managers\":[]"));
        assertFalse(emptyList.body().contains("\"id\""));

        HttpResponse<String> candidates = administrator.get(base + "/manager-candidates");
        assertEquals(200, candidates.statusCode(), candidates.body());
        assertTrue(candidates.body().contains("anna"));
        assertTrue(candidates.body().contains("zebra"));
        assertFalse(candidates.body().contains("security_admin"));
        assertFalse(candidates.body().contains("tech"));
        assignments.setUserSelectionAvailable(false);
        assertProblem(administrator.get(base + "/manager-candidates"), 503, "USER_SELECTION_UNAVAILABLE");
        assignments.setUserSelectionAvailable(true);
        assignments.setManagers(1, List.of("anna"));
        HttpResponse<String> filteredCandidates = administrator.get(base + "/manager-candidates");
        assertFalse(filteredCandidates.body().contains("anna"), filteredCandidates.body());
        assertTrue(administrator.get(base + "/managers").body().contains("anna"));
        assignments.setManagers(1, List.of());

        HttpResponse<String> required = administrator.post(base + "/managers", "{}");
        assertProblem(required, 422, "VALIDATION_FAILED");
        assertTrue(required.body().contains("USERNAME_REQUIRED"));
        assertTrue(required.body().contains("\"field\":\"username\""));
        HttpResponse<String> unknown = administrator.post(base + "/managers", "{\"username\":\"unknown\"}");
        assertProblem(unknown, 422, "USERNAME_UNKNOWN");
        assertTrue(unknown.body().contains("\"field\":\"username\""), unknown.body());
        HttpResponse<String> adminAssignment = administrator.post(base + "/managers", "{\"username\":\"security_admin\"}");
        assertProblem(adminAssignment, 409, "ADMINISTRATOR_CANNOT_MANAGE");
        assertTrue(adminAssignment.body().contains("\"field\":\"username\""));
        assertEquals(2, adminAssignment.body().split("ADMINISTRATOR_CANNOT_MANAGE", -1).length - 1);

        HttpResponse<String> first = administrator.post(base + "/managers", "{\"username\":\"Zebra\"}");
        assertEquals(201, first.statusCode(), first.body());
        assertEquals("{\"username\":\"zebra\"}", first.body());
        assertFalse(first.headers().firstValue("Location").isPresent());
        assertEquals(201, administrator.post(base + "/managers", "{\"username\":\"anna\"}").statusCode());
        assertProblem(administrator.post(base + "/managers", "{\"username\":\"zebra\"}"), 409,
                "ASSIGNMENT_ALREADY_EXISTS");
        HttpResponse<String> duplicate = administrator.post(base + "/managers", "{\"username\":\"zebra\"}");
        assertTrue(duplicate.body().contains("\"field\":\"username\""), duplicate.body());

        HttpResponse<String> listed = administrator.get(base + "/managers");
        assertTrue(listed.body().indexOf("anna") < listed.body().indexOf("zebra"), listed.body());
        assertFalse(listed.body().contains("\"id\""));
        assertFalse(listed.body().contains("passwordChangeRequired"));
        assertFalse(listed.body().contains("ROLE_") || listed.body().contains("RIGHT_"));
        assertEquals(204, administrator.delete(base + "/managers/anna").statusCode());
        assertProblem(administrator.delete(base + "/managers/anna"), 404, "ASSIGNMENT_NOT_FOUND");
        assertFalse(administrator.get(base + "/managers").body().contains("anna"));

        assignments.addUsername("anna+tag");
        assertEquals(201, administrator.post(base + "/managers", "{\"username\":\"anna+tag\"}").statusCode());
        assertEquals(204, administrator.delete(base + "/managers/anna%2Btag").statusCode());
    }

    @Test void contextNameIsDecodedAndAuthorizationPrecedesBodyValidation() {
        String name = "Küche &+%; GmbH";
        clients.create(name, ClientName.lookupKey(name), "security_admin");
        SliceHttpClient administrator = login("security_admin");
        String path = "/api/clients/K%C3%BCche%20%26%2B%25%3B%20GmbH";
        HttpResponse<String> found = administrator.get(path + "/managers");
        assertEquals(200, found.statusCode(), found.body());
        assertTrue(found.body().contains(name));
        assertProblem(administrator.post(path + "/managers", "not-json"), 422, "VALIDATION_FAILED");
    }

    @Test void promotionKeepsAssociateHiddenAndManagerRevokeIsCompleteAndRetryable() {
        SliceHttpClient administrator = login("security_admin");
        assignments.setAssociates(1, List.of("anna"));
        assignments.setExplicitInspectors(1, List.of("anna"));

        assertEquals(201, administrator.post("/api/clients/Acme/managers", "{\"username\":\"anna\"}").statusCode());
        assertTrue(administrator.get("/api/clients/Acme/managers").body().contains("anna"));
        assertFalse(administrator.get("/api/clients/Acme/associates").body().contains("anna"));
        assertTrue(assignments.inspectors(1).contains("anna"));

        assignments.setRevokeFailure(true);
        assertProblem(administrator.delete("/api/clients/Acme/managers/anna"), 503, "ASSIGNMENT_INCOMPLETE");
        assertTrue(assignments.managers(1).contains("anna"));
        assertFalse(assignments.inspectors(1).contains("anna"));
        assertFalse(assignments.associates(1).contains("anna"));
        assertEquals(204, administrator.delete("/api/clients/Acme/managers/anna").statusCode());
        assertProblem(administrator.delete("/api/clients/Acme/managers/anna"), 404, "ASSIGNMENT_NOT_FOUND");
    }

    @Test void passwordChangeAndCsrfAreEnforced() {
        SliceHttpClient forcedPasswordChange = login("password-change-required-admin");
        assertProblem(forcedPasswordChange.get("/api/clients/unknown/managers"), 403, "PASSWORD_CHANGE_REQUIRED");

        SliceHttpClient administrator = login("security_admin");
        assertProblem(administrator.postWithoutCsrf("/api/clients/Acme/managers", "{\"username\":\"anna\"}"),
                403, "CSRF_INVALID");
        assertProblem(administrator.postWithCsrf("/api/clients/Acme/managers", "{\"username\":\"anna\"}", "wrong"),
                403, "CSRF_INVALID");
        assertProblem(administrator.deleteWithoutCsrf("/api/clients/Acme/managers/anna"), 403, "CSRF_INVALID");
        assertProblem(administrator.deleteWithCsrf("/api/clients/Acme/managers/anna", "wrong"), 403, "CSRF_INVALID");
    }

    @Test void assignmentSetupFailuresUseStable503Errors() {
        SliceHttpClient administrator = login("security_admin");
        assignments.setManagers(1, List.of("anna"));
        assignments.setRevokeFailure(true);
        assertProblem(administrator.delete("/api/clients/Acme/managers/anna"), 503, "ASSIGNMENT_INCOMPLETE");
        assertEquals(204, administrator.delete("/api/clients/Acme/managers/anna").statusCode());
        access.setAuthoritiesAvailable(false);
        assertProblem(administrator.post("/api/clients/Acme/managers", "{\"username\":\"anna\"}"),
                503, "RIGHTS_SETUP_UNAVAILABLE");
        assertProblem(administrator.delete("/api/clients/Acme/managers/anna"), 503, "RIGHTS_SETUP_UNAVAILABLE");
        access.setAuthoritiesAvailable(true);
        assignments.setManagers(1, List.of("anna"));
        assignments.setAssociates(1, List.of("anna"));
        assignments.setExplicitInspectors(1, List.of("anna"));
        assignments.setAssignmentFailure(true);
        assertProblem(administrator.delete("/api/clients/Acme/managers/anna"), 503, "ASSIGNMENT_INCOMPLETE");
        assertProblem(administrator.post("/api/clients/Acme/managers", "{\"username\":\"anna\"}"),
                503, "ASSIGNMENT_INCOMPLETE");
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
        assertTrue(response.body().contains("\"code\":\"" + code + "\""), response.body());
    }
}
