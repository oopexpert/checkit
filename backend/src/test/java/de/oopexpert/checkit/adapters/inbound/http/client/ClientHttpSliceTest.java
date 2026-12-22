package de.oopexpert.checkit.adapters.inbound.http.client;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.FakeClientRepository;
import de.oopexpert.checkit.FakeClientAssignment;
import de.oopexpert.checkit.adapters.outbound.security.FakeClientAccess;
import de.oopexpert.checkit.domain.client.ClientContentCounts;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.support.SliceHttpClient;
import de.oopexpert.checkit.support.TestApplication;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("server")
class ClientHttpSliceTest {
    private static TestApplication application;
    private static FakeClientRepository repository;
    private static FakeClientAssignment assignments;
    private static FakeClientAccess access;

    @BeforeAll
    static void startSlice() {
        application = TestApplication.slice();
        repository = application.clientRepository();
        assignments = application.clientAssignment();
        access = application.fakeClientAccess();
    }

    @AfterAll
    static void stopSlice() { application.close(); }

    @BeforeEach
    void resetState() {
        repository.reset(); assignments.reset(); access.reset();
        application.checkProfileRepository().reset();
        application.qualityElementTypeRepository().reset();
        application.qualityElementRepository().reset();
        application.profileReleaseRepository().reset();
        application.checkRepository().reset();
    }

    @Test
    void anonymousRequestsAreUnauthorized() {
        SliceHttpClient client = new SliceHttpClient(application.httpPort());
        assertEquals(401, client.get(ClientController.PATH).statusCode());
        client.session();
        assertEquals(401, client.post(ClientController.PATH, "{\"name\":\"Acme\"}").statusCode());
    }

    @Test
    void nonAdministratorCannotReadOrCreateClients() {
        SliceHttpClient client = new SliceHttpClient(application.httpPort());
        assertEquals(200, client.login("ordinary-user").statusCode());
        HttpResponse<String> get = client.get(ClientController.PATH);
        HttpResponse<String> post = client.post(ClientController.PATH, "{\"name\":\"Acme\"}");
        assertEquals(403, get.statusCode(), get.body());
        assertEquals(403, post.statusCode(), post.body());
        assertTrue(post.body().contains("FORBIDDEN"));
        assertTrue(repository.findAll().isEmpty());
    }

    @Test
    void nonAdministratorCannotReadClientDetail() {
        SliceHttpClient administrator = administrator();
        assertEquals(201, administrator.post(ClientController.PATH, "{\"name\":\"Acme\"}").statusCode());

        SliceHttpClient ordinary = new SliceHttpClient(application.httpPort());
        assertEquals(200, ordinary.login("ordinary-user").statusCode());
        HttpResponse<String> response = ordinary.get(ClientController.PATH + "/Acme");

        assertEquals(403, response.statusCode(), response.body());
        assertTrue(response.body().contains("FORBIDDEN"));
    }

    @Test
    void contentCountsOfClient() throws Exception {
        SliceHttpClient administrator = administrator();
        var saved = repository.create("Acme", ClientName.lookupKey("Acme"), "security_admin");
        repository.setContent(saved.id(), new ClientContentCounts(5, 8, 40, 2, 1));

        HttpResponse<String> response = administrator.get(ClientController.PATH + "/Acme");

        assertEquals(200, response.statusCode(), response.body());
        var body = new com.fasterxml.jackson.databind.ObjectMapper().readTree(response.body());
        assertEquals(java.util.Set.of("name", "version", "counts"), fieldNames(body));
        assertEquals(java.util.Set.of("categories", "checkElementTypes", "unitsUnderTest", "profiles", "releasedProfiles",
                "checks"), fieldNames(body.path("counts")));
        assertEquals(5, body.path("counts").path("categories").asInt());
        assertEquals(8, body.path("counts").path("checkElementTypes").asInt());
        assertEquals(40, body.path("counts").path("unitsUnderTest").asInt());
        assertEquals(2, body.path("counts").path("profiles").asInt());
        assertEquals(1, body.path("counts").path("releasedProfiles").asInt());
        assertEquals(0, body.path("counts").path("checks").asInt());
        assertFalse(response.body().contains("\"id\""));
    }

    @Test
    void contentCountsContainChecks() throws Exception {
        SliceHttpClient administrator = administrator();
        var acme = repository.create("Acme", ClientName.lookupKey("Acme"), "security_admin");
        var other = repository.create("Other", ClientName.lookupKey("Other"), "security_admin");
        addChecks(acme.id(), 3);
        addChecks(other.id(), 2);

        HttpResponse<String> response = administrator.get(ClientController.PATH + "/Acme");

        assertEquals(200, response.statusCode(), response.body());
        var counts = new com.fasterxml.jackson.databind.ObjectMapper().readTree(response.body()).path("counts");
        assertEquals(3, counts.path("checks").asInt(), "nur die Pruefungen dieses Mandanten");
        assertFalse(response.body().contains("\"id\""));
    }

    @Test
    void administratorDeletesClientWithChecks() {
        SliceHttpClient administrator = administrator();
        var acme = repository.create("Acme", ClientName.lookupKey("Acme"), "security_admin");
        var other = repository.create("Other", ClientName.lookupKey("Other"), "security_admin");
        addChecks(acme.id(), 3);
        addChecks(other.id(), 2);
        assignments.setUsernames(java.util.List.of("security_admin"));
        assignments.setAdministrators(java.util.Set.of("security_admin"));

        HttpResponse<String> deleted = administrator.delete(ClientController.PATH + "/Acme");

        assertEquals(204, deleted.statusCode(), deleted.body());
        assertTrue(repository.findById(acme.id()).isEmpty());
        assertEquals(0, application.checkRepository().list(new de.oopexpert.checkit.domain.check.CheckScope(acme.id(), null)).size());
        assertEquals(2, application.checkRepository().list(new de.oopexpert.checkit.domain.check.CheckScope(other.id(), null)).size(),
                "Pruefungen anderer Mandanten bleiben");
        assertEquals(2, repository.countContent(other.id()).checks());
    }

    private void addChecks(long clientId, int count) {
        var profile = application.checkProfileRepository().create(clientId, "Standard", "manager");
        application.profileReleaseRepository().setCurrent(clientId, profile.id(),
                new de.oopexpert.checkit.domain.release.ProfileRelease(1, java.time.Instant.parse("2026-12-10T12:00:00Z"), "manager"));
        for (int i = 0; i < count; i++) {
            application.checkRepository().putWithStatus(new de.oopexpert.checkit.domain.check.CheckScope(clientId, null),
                    java.util.UUID.randomUUID(), profile.id(), "inspector");
        }
    }

    @Test
    void clientDetailRequiresPasswordChangeBeforeAllowingAdministratorAccess() {
        SliceHttpClient client = new SliceHttpClient(application.httpPort());
        assertEquals(200, client.login("password-change-required-admin").statusCode());

        HttpResponse<String> response = client.get(ClientController.PATH + "/missing");

        assertEquals(403, response.statusCode(), response.body());
        assertTrue(response.body().contains("PASSWORD_CHANGE_REQUIRED"));
    }

    @Test
    void invalidNameReturnsFieldErrorForm() {
        SliceHttpClient client = administrator();
        HttpResponse<String> response = client.post(ClientController.PATH, "{\"name\":\"bad/name\"}");
        assertEquals(422, response.statusCode(), response.body());
        assertTrue(response.body().contains("NAME_INVALID"));
        assertTrue(response.body().contains("\"field\":\"name\""));
        assertTrue(response.body().contains("\"fieldErrors\""));
    }

    @Test
    void duplicateNameReturnsConflictWithFieldError() {
        SliceHttpClient client = administrator();
        assertEquals(201, client.post(ClientController.PATH, "{\"name\":\"Acme\"}").statusCode());
        HttpResponse<String> duplicate = client.post(ClientController.PATH, "{\"name\":\" acme \"}");
        assertEquals(409, duplicate.statusCode(), duplicate.body());
        assertTrue(duplicate.body().contains("CLIENT_ALREADY_EXISTS"));
        assertTrue(duplicate.body().contains("NAME_TAKEN"));
        assertTrue(duplicate.body().contains("\"field\":\"name\""));
    }

    @Test
    void successfulCreateAndGetReturnSortedIdFreeList() {
        SliceHttpClient client = administrator();
        assertEquals(201, client.post(ClientController.PATH, "{\"name\":\"Zebra\"}").statusCode());
        assertEquals(201, client.post(ClientController.PATH, "{\"name\":\"Acme\"}").statusCode());
        HttpResponse<String> list = client.get(ClientController.PATH);
        assertEquals(200, list.statusCode(), list.body());
        assertTrue(list.body().indexOf("Acme") < list.body().indexOf("Zebra"), list.body());
        assertFalse(list.body().contains("\"id\""), list.body());
    }

    @Test
    void missingOrInvalidCsrfProofIsForbidden() {
        SliceHttpClient client = administrator();
        assertEquals(403, client.postWithoutCsrf(ClientController.PATH, "{\"name\":\"No token\"}").statusCode());
        assertEquals(403, client.postWithCsrf(ClientController.PATH, "{\"name\":\"Wrong token\"}", "not-a-token").statusCode());
        assertEquals(403, client.putWithoutCsrf(ClientController.PATH + "/missing", "not-json").statusCode());
        assertTrue(repository.findAll().isEmpty());
    }

    @Test
    void renameValidationAndEncodedPathAreHttpContracts() {
        SliceHttpClient client = administrator();
        assertEquals(201, client.post(ClientController.PATH, "{\"name\":\"Name+Plus%;x\"}").statusCode());
        HttpResponse<String> found = client.get(ClientController.PATH + "/Name%2BPlus%25%3Bx");
        assertEquals(200, found.statusCode(), found.body());
        assertTrue(found.body().contains("Name+Plus%;x"));

        HttpResponse<String> invalid = client.put(ClientController.PATH + "/Name%2BPlus%25%3Bx",
                "{\"name\":\"bad/name\",\"version\":0}");
        assertEquals(422, invalid.statusCode(), invalid.body());
        assertTrue(invalid.body().contains("NAME_INVALID"));
        assertEquals(201, client.post(ClientController.PATH, "{\"name\":\"Other\"}").statusCode());
        HttpResponse<String> duplicate = client.put(ClientController.PATH + "/Name%2BPlus%25%3Bx",
                "{\"name\":\"Other\",\"version\":0}");
        assertEquals(409, duplicate.statusCode(), duplicate.body());
        assertTrue(duplicate.body().contains("NAME_TAKEN"));
    }

    @Test
    void renameReturnsConflictWithVersionErrorWithoutFieldErrors() {
        SliceHttpClient client = administrator();
        assertEquals(201, client.post(ClientController.PATH, "{\"name\":\"Acme\"}").statusCode());
        assertEquals(200, client.put(ClientController.PATH + "/Acme", "{\"name\":\"Current\",\"version\":0}").statusCode());

        HttpResponse<String> stale = client.put(ClientController.PATH + "/Current",
                "{\"name\":\"Stale\",\"version\":0}");

        assertEquals(409, stale.statusCode(), stale.body());
        assertTrue(stale.body().contains("VERSION_CONFLICT"));
        assertFalse(stale.body().contains("fieldErrors"));
    }

    @Test
    void renameMissingClientAndOldAddressReturnNotFound() {
        SliceHttpClient client = administrator();
        HttpResponse<String> missing = client.put(ClientController.PATH + "/Missing",
                "{\"name\":\"Brand New\",\"version\":0}");
        assertEquals(404, missing.statusCode(), missing.body());
        assertTrue(missing.body().contains("CLIENT_NOT_FOUND"));

        assertEquals(201, client.post(ClientController.PATH, "{\"name\":\"Acme\"}").statusCode());
        assertEquals(200, client.put(ClientController.PATH + "/Acme", "{\"name\":\"Renamed\",\"version\":0}").statusCode());
        HttpResponse<String> oldAddress = client.get(ClientController.PATH + "/Acme");
        assertEquals(404, oldAddress.statusCode(), oldAddress.body());
        assertTrue(oldAddress.body().contains("CLIENT_NOT_FOUND"));
    }

    @Test
    void renameAllowsCaseChangeAndRejectsAnotherClientsName() {
        SliceHttpClient client = administrator();
        assertEquals(201, client.post(ClientController.PATH, "{\"name\":\"acme\"}").statusCode());
        HttpResponse<String> caseChange = client.put(ClientController.PATH + "/acme",
                "{\"name\":\"ACME\",\"version\":0}");
        assertEquals(200, caseChange.statusCode(), caseChange.body());
        assertTrue(caseChange.body().contains("\"name\":\"ACME\""));

        assertEquals(201, client.post(ClientController.PATH, "{\"name\":\"Other\"}").statusCode());
        HttpResponse<String> taken = client.put(ClientController.PATH + "/ACME",
                "{\"name\":\"Other\",\"version\":1}");
        assertEquals(409, taken.statusCode(), taken.body());
        assertTrue(taken.body().contains("NAME_TAKEN"));
    }

    @Test
    void administratorDeletesNonEmptyClient() {
        SliceHttpClient client = administrator();
        var saved = repository.create("Acme", ClientName.lookupKey("Acme"), "security_admin");
        assignments.setUsernames(java.util.List.of("anna", "security_admin"));
        assignments.setAdministrators(java.util.Set.of("security_admin"));
        assignments.setManagers(saved.id(), java.util.List.of("anna"));
        repository.setContent(saved.id(), new ClientContentCounts(1, 1, 1, 1));

        HttpResponse<String> deleted = client.delete(ClientController.PATH + "/Acme");

        assertEquals(204, deleted.statusCode(), deleted.body());
        assertTrue(deleted.body().isEmpty());
        assertTrue(repository.findAll().isEmpty());
        assertTrue(assignments.listUsernames().contains("anna"));
        assertTrue(repository.calls().contains("deleteWithSchema:" + saved.id()));

        HttpResponse<String> repeated = client.delete(ClientController.PATH + "/Acme");
        assertEquals(404, repeated.statusCode(), repeated.body());
        assertTrue(client.post(ClientController.PATH, "{\"name\":\"Acme\"}").statusCode() == 201);
        assertTrue(assignments.listUsernames().contains("anna"));
    }

    @Test
    void deleteRequiresAdministratorBeforeAnyEffects() {
        SliceHttpClient administrator = administrator();
        access.clearCalls();
        var saved = repository.create("Deletable", ClientName.lookupKey("Deletable"), "security_admin");
        application.checkProfileRepository().create(saved.id(), "Blocked Profile", "manager");
        repository.setContent(saved.id(), new ClientContentCounts(0, 0, 0, 1));
        assignments.setManagers(saved.id(), java.util.List.of("anna"));
        assignments.setUsernames(java.util.List.of("anna", "inspector", "foreign-manager", "security_admin"));

        SliceHttpClient anonymous = new SliceHttpClient(application.httpPort());
        anonymous.session();
        assertEquals(401, anonymous.delete(ClientController.PATH + "/Deletable").statusCode());
        for (String user : java.util.List.of("ordinary-user", "inspector", "foreign-manager")) {
            SliceHttpClient denied = new SliceHttpClient(application.httpPort());
            assertEquals(200, denied.login(user).statusCode());
            assertEquals(403, denied.delete(ClientController.PATH + "/Deletable").statusCode());
        }
        SliceHttpClient forced = new SliceHttpClient(application.httpPort());
        assertEquals(200, forced.login("password-change-required-admin").statusCode());
        HttpResponse<String> passwordRequired = forced.delete(ClientController.PATH + "/Deletable");
        assertEquals(403, passwordRequired.statusCode(), passwordRequired.body());
        assertTrue(passwordRequired.body().contains("PASSWORD_CHANGE_REQUIRED"));

        assertTrue(repository.findById(saved.id()).isPresent());
        assertFalse(repository.calls().stream().anyMatch(call -> call.startsWith("deleteWithSchema:")));
        assertTrue(assignments.calls().isEmpty());
        assertTrue(access.calls().isEmpty());
        assertEquals(0, repository.calls().stream().filter(call -> call.startsWith("countContent:")).count());
    }

    @Test
    void deleteCsrfDoesNotChangeClientOrAssignments() throws Exception {
        SliceHttpClient client = administrator();
        access.clearCalls();
        var saved = repository.create("Protected", ClientName.lookupKey("Protected"), "security_admin");
        assignments.setManagers(saved.id(), java.util.List.of("anna"));
        repository.setContent(saved.id(), new ClientContentCounts(2, 1, 5, 1));

        assertEquals(403, client.deleteWithoutCsrf(ClientController.PATH + "/Protected").statusCode());
        assertEquals(403, client.deleteWithCsrf(ClientController.PATH + "/Protected", "wrong-token").statusCode());
        assertTrue(repository.findById(saved.id()).isPresent());
        assertTrue(access.calls().isEmpty());
        assertTrue(assignments.calls().isEmpty());

        assertTrue(repository.findAll().stream().anyMatch(value -> value.id() == saved.id()));
        assertTrue(access.calls().isEmpty());
        assertTrue(assignments.calls().isEmpty());
    }

    private static java.util.Set<String> fieldNames(com.fasterxml.jackson.databind.JsonNode node) {
        java.util.Set<String> fields = new java.util.HashSet<>();
        node.fieldNames().forEachRemaining(fields::add);
        return fields;
    }

    private SliceHttpClient administrator() {
        SliceHttpClient client = new SliceHttpClient(application.httpPort());
        assertEquals(200, client.login("security_admin").statusCode());
        return client;
    }
}
