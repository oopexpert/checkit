package de.oopexpert.checkit.adapters.inbound.http.client;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.support.SliceHttpClient;
import de.oopexpert.checkit.support.TestApplication;
import java.net.http.HttpResponse;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("server")
class MyClientsHttpSliceTest {
    private static TestApplication application;
    private static long acmeId;
    private static long betaId;

    @BeforeAll static void startSlice() { application = TestApplication.slice(); }
    @AfterAll static void stopSlice() { application.close(); }

    @BeforeEach void resetState() {
        application.clientRepository().reset();
        acmeId = application.clientRepository().create("Acme", ClientName.lookupKey("Acme"), "security_admin").id();
        betaId = application.clientRepository().create("Beta", ClientName.lookupKey("Beta"), "security_admin").id();
        application.fakeClientAccess().reset();
    }

    @Test void listsAssignedClientsAndReturnsMemberContextWithoutIds() {
        application.fakeClientAccess().setClientRoles(Map.of(acmeId, ClientRole.MANAGER, betaId, ClientRole.INSPECTOR));
        SliceHttpClient member = login("member");
        assertTrue(member.session().body().contains("\"myClients\":true"));

        HttpResponse<String> list = member.get(MyClientsController.PATH);
        assertEquals(200, list.statusCode(), list.body());
        assertTrue(list.body().contains("MANAGER") && list.body().contains("INSPECTOR"), list.body());
        assertFalse(list.body().contains("\"id\"") || list.body().contains("RIGHT_") || list.body().contains("passwordChangeRequired"));
        HttpResponse<String> detail = member.get(MyClientsController.PATH + "/Acme");
        assertEquals(200, detail.statusCode(), detail.body());
        assertTrue(detail.body().contains("\"name\":\"Acme\"") && detail.body().contains("\"role\":\"MANAGER\""),
                detail.body());
        HttpResponse<String> encoded = member.get(MyClientsController.PATH + "/Acm%65");
        assertEquals(200, encoded.statusCode(), encoded.body());
    }

    @Test void sessionAndAdministratorAndPasswordChangeBoundariesAreEnforced() {
        SliceHttpClient anonymous = new SliceHttpClient(application.httpPort());
        assertEquals(401, anonymous.get(MyClientsController.PATH).statusCode());
        SliceHttpClient administrator = login("security_admin");
        assertTrue(administrator.session().body().contains("\"myClients\":false"));
        assertEquals(403, administrator.get(MyClientsController.PATH).statusCode());
        assertEquals(403, administrator.get(MyClientsController.PATH + "/Acme").statusCode());
        SliceHttpClient forcedPasswordChange = login("password-change-required-admin");
        assertTrue(forcedPasswordChange.get(MyClientsController.PATH).body().contains("PASSWORD_CHANGE_REQUIRED"));
        assertTrue(forcedPasswordChange.get(MyClientsController.PATH + "/Acme").body().contains("PASSWORD_CHANGE_REQUIRED"));
        assertTrue(forcedPasswordChange.session().body().contains("\"manageClients\":false"));
    }

    @Test void passwordChangeRequiredAdministratorHasConsistentLoginAndSessionPermissions() {
        SliceHttpClient administrator = new SliceHttpClient(application.httpPort());
        HttpResponse<String> login = administrator.login("password-change-required-admin");
        assertEquals(200, login.statusCode(), login.body());
        String loginPermissions = permissions(login.body());
        String sessionPermissions = permissions(administrator.session().body());

        assertEquals(loginPermissions, sessionPermissions);
        assertTrue(sessionPermissions.contains("\"manageClients\":false"), sessionPermissions);
    }

    @Test void foreignAndMissingClientAreIndistinguishable() {
        application.fakeClientAccess().setClientRoles(Map.of(betaId, ClientRole.MANAGER));
        SliceHttpClient member = login("member");

        HttpResponse<String> foreign = member.get(MyClientsController.PATH + "/Acme");
        HttpResponse<String> missing = member.get(MyClientsController.PATH + "/Never-created");
        assertEquals(404, foreign.statusCode());
        assertEquals(404, missing.statusCode());
        assertEquals(foreign.headers().firstValue("Content-Type"), missing.headers().firstValue("Content-Type"));
        assertTrue(hasRequestIdFormat(foreign.body()), foreign.body());
        assertTrue(hasRequestIdFormat(missing.body()), missing.body());
        assertEquals(normalizeRequestId(foreign.body()), normalizeRequestId(missing.body()));
        assertTrue(foreign.body().contains("CLIENT_NOT_FOUND"));
    }

    @Test void associateCanSeeClientButIsForbiddenFromCheckArea() {
        application.fakeClientAccess().setClientRoles(Map.of(acmeId, ClientRole.ASSOCIATE));
        SliceHttpClient associate = login("member");
        HttpResponse<String> list = associate.get(MyClientsController.PATH);
        assertEquals(200, list.statusCode(), list.body());
        assertTrue(list.body().contains("\"role\":\"ASSOCIATE\""), list.body());
        HttpResponse<String> detail = associate.get(MyClientsController.PATH + "/Acme");
        assertEquals(200, detail.statusCode(), detail.body());
        assertTrue(detail.body().contains("\"role\":\"ASSOCIATE\""), detail.body());

        HttpResponse<String> checkArea = associate.get("/api/clients/Acme/checks");
        assertEquals(403, checkArea.statusCode(), checkArea.body());
        assertTrue(checkArea.body().contains("FORBIDDEN"), checkArea.body());
        HttpResponse<String> foreign = associate.get(MyClientsController.PATH + "/Beta");
        assertEquals(404, foreign.statusCode(), foreign.body());
    }

    @Test void missingPermissionReferencesFailClosedToEmptyListAnd404() {
        application.fakeClientAccess().setClientRoles(Map.of(acmeId, ClientRole.MANAGER));
        application.fakeClientAccess().setAuthoritiesAvailable(false);
        SliceHttpClient member = login("member");
        assertEquals("{\"clients\":[]}", member.get(MyClientsController.PATH).body());
        assertEquals(404, member.get(MyClientsController.PATH + "/Acme").statusCode());
    }

    private static SliceHttpClient login(String username) {
        SliceHttpClient client = new SliceHttpClient(application.httpPort());
        HttpResponse<String> response = client.login(username);
        assertEquals(200, response.statusCode());
        assertTrue(response.body().contains("\"myClients\":"
                + !response.body().contains("\"manageClients\":true")), response.body());
        return client;
    }

    private static boolean hasRequestIdFormat(String body) {
        return body.matches("(?s).*\"requestId\":\"[0-9a-f]{8}\".*");
    }

    private static String normalizeRequestId(String body) {
        return body.replaceAll("\"requestId\":\"[0-9a-f]{8}\"", "\"requestId\":\"<normalized>\"");
    }

    private static String permissions(String body) {
        java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("\\\"permissions\\\":\\{[^}]+\\}")
                .matcher(body);
        assertTrue(matcher.find(), body);
        return matcher.group();
    }
}
