package de.oopexpert.checkit.adapters.inbound.http.client;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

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
class InspectorHttpSliceTest {
    private static TestApplication application;
    private static String base;

    @BeforeAll static void startSlice() { application = TestApplication.slice(); }
    @AfterAll static void stopSlice() { application.close(); }

    @BeforeEach void resetState() {
        var clients = application.clientRepository();
        clients.reset(); clients.create("Küche &+%; GmbH", ClientName.lookupKey("Küche &+%; GmbH"), "security_admin");
        base = "/api/clients/K%C3%BCche%20%26%2B%25%3B%20GmbH";
        var assignments = application.clientAssignment();
        assignments.reset();
        assignments.setUsernames(List.of("manager", "anna", "bob", "inspector", "security_admin", "tech"));
        assignments.setTechnicalUsernames(List.of("tech"));
        assignments.setAdministrators(Set.of("security_admin"));
        assignments.setManagers(1, List.of("manager", "manager_b"));
        assignments.setInspectRightHolders(1, List.of("manager", "anna", "inspector"));
        assignments.setAssociates(1, List.of("anna", "inspector", "bob", "manager", "manager_b"));
        assignments.setExplicitInspectors(1, List.of("anna", "inspector"));
        application.fakeClientAccess().reset();
        application.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
    }

    @Test void requiresManagerAndHidesForeignClientEquallyWithMissing() {
        var anonymous = new SliceHttpClient(application.httpPort());
        List<InspectorRoute> routes = List.of(
                new InspectorRoute("GET", base + "/inspectors"),
                new InspectorRoute("GET", base + "/inspector-candidates"),
                new InspectorRoute("POST", base + "/inspectors"));
        routes = new java.util.ArrayList<>(routes);
        routes.add(new InspectorRoute("DELETE", base + "/inspectors/anna"));
        anonymous.session();
        for (InspectorRoute route : routes) {
            assertEquals(401, request(anonymous, route).statusCode(), route.toString());
        }

        var administrator = login("security_admin");
        application.fakeClientAccess().setClientRoles(Map.of());
        for (InspectorRoute route : routes) {
            assertProblem(request(administrator, route), 403, "FORBIDDEN");
        }

        var inspector = login("inspector");
        application.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        for (InspectorRoute route : routes) {
            assertProblem(request(inspector, route), 403, "FORBIDDEN");
        }

        var manager = login("manager");
        application.fakeClientAccess().setClientRoles(Map.of(2L, ClientRole.MANAGER));
        for (InspectorRoute route : routes) {
            InspectorRoute missingRoute = new InspectorRoute(route.method(), route.path().replace(base,
                    "/api/clients/Never-created"));
            var foreign = request(manager, route);
            var missing = request(manager, missingRoute);
            assertEquals(404, foreign.statusCode(), foreign.body());
            assertEquals(foreign.statusCode(), missing.statusCode());
            assertEquals(foreign.headers().firstValue("Content-Type"), missing.headers().firstValue("Content-Type"));
            assertEquals(normalizeRequestId(foreign.body()), normalizeRequestId(missing.body()));
            assertTrue(foreign.body().contains("CLIENT_NOT_FOUND"));
        }
    }

    @Test void listsRolesAndAssociateCandidatesAndAssignsWithStableConflicts() {
        var manager = login("manager");
        var list = manager.get(base + "/inspectors");
        assertEquals(200, list.statusCode(), list.body());
        assertTrue(list.body().contains("\"username\":\"manager\"")
                && list.body().contains("\"role\":\"MANAGER\""), list.body());
        assertTrue(list.body().contains("\"username\":\"anna\"")
                && list.body().contains("\"role\":\"INSPECTOR\""), list.body());
        assertFalse(list.body().contains("\"id\"") || list.body().contains("passwordChangeRequired"));
        var candidates = manager.get(base + "/inspector-candidates").body();
        assertTrue(candidates.contains("bob") && !candidates.contains("manager") && !candidates.contains("security_admin"), candidates);

        assertProblem(manager.post(base + "/inspectors", "{}"), 422, "VALIDATION_FAILED");
        assertTrue(manager.post(base + "/inspectors", "{}").body().contains("USERNAME_REQUIRED"));
        var unknown = manager.post(base + "/inspectors", "{\"username\":\"missing\"}");
        var foreign = manager.post(base + "/inspectors", "{\"username\":\"foreign\"}");
        assertProblem(unknown, 409, "ASSOCIATE_REQUIRED");
        assertProblem(foreign, 409, "ASSOCIATE_REQUIRED");
        assertEquals(normalizeRequestId(unknown.body()), normalizeRequestId(foreign.body()));
        assertTrue(unknown.body().contains("\"field\":\"username\",\"code\":\"ASSOCIATE_REQUIRED\""), unknown.body());
        assertProblem(manager.post(base + "/inspectors", "{\"username\":\"manager\"}"), 409, "INSPECTOR_VIA_MANAGER");
        assertProblem(manager.post(base + "/inspectors", "{\"username\":\"manager_b\"}"), 409, "INSPECTOR_VIA_MANAGER");
        assertProblem(manager.post(base + "/inspectors", "{\"username\":\"security_admin\"}"), 409,
                "ASSOCIATE_REQUIRED");
        assertProblem(manager.post(base + "/inspectors", "{\"username\":\"anna\"}"), 409,
                "ASSIGNMENT_ALREADY_EXISTS");
        assertProblem(manager.post(base + "/inspectors", "{\"username\":\"inspector\"}"), 409,
                "ASSIGNMENT_ALREADY_EXISTS");
        assertEquals(201, manager.post(base + "/inspectors", "{\"username\":\"bob\"}").statusCode());
        assertTrue(manager.get(base + "/inspectors").body().contains("bob"));

        assertProblem(manager.delete(base + "/inspectors/manager"), 409, "INSPECTOR_VIA_MANAGER");
        assertEquals(204, manager.delete(base + "/inspectors/anna").statusCode());
        assertFalse(manager.get(base + "/inspectors").body().contains("\"username\":\"anna\""));
        assertTrue(manager.get(base + "/inspector-candidates").body().contains("anna"));
        application.clientAssignment().addUsername("anna+tag");
        application.clientAssignment().setAssociates(1, List.of("anna+tag"));
        application.clientAssignment().addInspector(1, "anna+tag");
        assertEquals(204, manager.delete(base + "/inspectors/anna%2Btag").statusCode());
        assertProblem(manager.delete(base + "/inspectors/anna"), 404, "ASSIGNMENT_NOT_FOUND");

        application.clientAssignment().setUserSelectionAvailable(false);
        assertEquals(200, manager.get(base + "/inspector-candidates").statusCode());
        assertEquals(204, manager.delete(base + "/inspectors/bob").statusCode());
        var afterUnavailableSelectionRevoke = manager.get(base + "/inspectors");
        assertEquals(200, afterUnavailableSelectionRevoke.statusCode());
        assertFalse(afterUnavailableSelectionRevoke.body().contains("\"username\":\"bob\""));
    }

    @Test void authorizationAndCsrfPrecedeBodyParsing() {
        var inspector = login("inspector");
        application.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.INSPECTOR));
        assertProblem(inspector.post(base + "/inspectors", "not-json"), 403, "FORBIDDEN");
        var associate = login("bob");
        application.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.ASSOCIATE));
        assertProblem(associate.post(base + "/inspectors", "not-json"), 403, "FORBIDDEN");
        var manager = login("manager");
        assertProblem(manager.postWithoutCsrf(base + "/inspectors", "{\"username\":\"bob\"}"), 403,
                "CSRF_INVALID");
        assertProblem(manager.postWithCsrf(base + "/inspectors", "{\"username\":\"bob\"}", "wrong"), 403,
                "CSRF_INVALID");
        assertProblem(manager.deleteWithoutCsrf(base + "/associates/anna"), 403, "CSRF_INVALID");
        assertProblem(manager.deleteWithCsrf(base + "/associates/anna", "wrong"), 403, "CSRF_INVALID");
        assertProblem(manager.deleteWithoutCsrf(base + "/inspectors/anna"), 403, "CSRF_INVALID");
        assertProblem(manager.deleteWithCsrf(base + "/inspectors/anna", "wrong"), 403, "CSRF_INVALID");
        application.fakeClientAccess().setClientRoles(Map.of(1L, ClientRole.MANAGER));
        assertProblem(manager.post(base + "/inspectors", "not-json"), 422, "VALIDATION_FAILED");
    }

    private static SliceHttpClient login(String username) {
        SliceHttpClient client = new SliceHttpClient(application.httpPort());
        assertEquals(200, client.login(username).statusCode());
        return client;
    }
    private static HttpResponse<String> request(SliceHttpClient client, InspectorRoute route) {
        return route.method().equals("POST")
                ? client.post(route.path(), "{\"username\":\"bob\"}")
                : route.method().equals("DELETE") ? client.delete(route.path()) : client.get(route.path());
    }
    private record InspectorRoute(String method, String path) { }
    private static void assertProblem(HttpResponse<String> response, int status, String code) {
        assertEquals(status, response.statusCode(), response.body());
        assertTrue(response.body().contains("\"code\":\"" + code + "\""), response.body());
    }
    private static String normalizeRequestId(String body) {
        return body.replaceAll("\"requestId\":\"[0-9a-f]{8}\"", "\"requestId\":\"<normalized>\"");
    }
}
