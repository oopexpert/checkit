package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestApplication;
import de.oopexpert.checkit.support.TestDatabase;
import de.oopexpert.checkit.domain.SessionToken;
import de.oopexpert.checkit.adapters.outbound.persistence.JdbcClientExistence;
import de.oopexpert.checkit.adapters.outbound.security.ClientSecuredObject;
import de.oopexpert.checkit.adapters.outbound.security.JdbcBusinessObjectResolver;
import de.oopexpert.security.bootstrap.SecurityAssembly;
import de.oopexpert.security.bootstrap.SecurityConfig;
import de.oopexpert.security.domain.model.SecurityAction;
import de.oopexpert.security.domain.model.SecuritySystem;
import de.oopexpert.security.domain.model.ids.SubjectId;
import de.oopexpert.security.ports.inbound.command.CreateUserCommand;
import de.oopexpert.security.ports.inbound.command.AddRightToRoleCommand;
import de.oopexpert.security.ports.inbound.command.CreateRoleCommand;
import de.oopexpert.security.ports.inbound.command.GrantPermissionCommand;
import de.oopexpert.security.ports.inbound.command.LoginCommand;
import de.oopexpert.security.ports.inbound.command.SetAllowedAuthoritiesCommand;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.DriverManager;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("integration")
class ClientApiIT {
    private static final String INITIAL_ADMIN_PASSWORD = "Dummy-Initial-Admin-Password-1";
    private static final String ADMIN_PASSWORD = "Changed-Admin-Password-2";
    private static final String USER_PASSWORD = "Initial-User-Password-3";
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    @Test
    void enforcesAccessCsrfBootstrapsAndReturnsSortedIdFreeClientList() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (TestApplication application = TestApplication.started(settings(database))) {
            int port = application.httpPort();
            assertEquals(401, get(port, ClientController.PATH, null).statusCode());
            Session anonymous = anonymousSession(port);
            HttpResponse<String> anonymousCreate = post(port, ClientController.PATH, anonymous, "{\"name\":\"No session\"}");
            assertEquals(401, anonymousCreate.statusCode(), anonymousCreate.body());

            Session admin = login(port, "security_admin", INITIAL_ADMIN_PASSWORD, null);
            assertTrue(admin.loginBody().contains("\"manageClients\":false"), admin.loginBody());
            assertEquals(403, get(port, ClientController.PATH, admin).statusCode());
            assertEquals(204, changePassword(port, admin, INITIAL_ADMIN_PASSWORD, ADMIN_PASSWORD).statusCode());
            admin = login(port, "security_admin", ADMIN_PASSWORD, null);
            assertTrue(admin.loginBody().contains("\"manageClients\":true"), admin.loginBody());

            HttpResponse<String> missingCsrf = postWithoutCsrf(port, ClientController.PATH, admin, "{\"name\":\"Nope\"}");
            assertEquals(403, missingCsrf.statusCode());
            assertTrue(missingCsrf.body().contains("CSRF_INVALID"));
            Session wrongCsrf = new Session(admin.csrfCookie(), "not-a-token", admin.sessionCookie(), admin.loginBody());
            HttpResponse<String> invalidCsrf = post(port, ClientController.PATH, wrongCsrf, "{\"name\":\"Nope\"}");
            assertEquals(403, invalidCsrf.statusCode());
            assertTrue(invalidCsrf.body().contains("CSRF_INVALID"));

            HttpResponse<String> first = post(port, ClientController.PATH, admin, "{\"name\":\"Zebra\"}");
            assertEquals(201, first.statusCode(), first.body());
            assertEquals("/api/clients/Zebra", first.headers().firstValue("Location").orElseThrow());
            assertFalse(first.body().contains("\"id\""));
            long firstClientId = clientId(database, "Zebra");
            grantAdministratorClientRights(database, firstClientId);
            assertTrue(application.authentication().bind(new SessionToken(admin.sessionCookie().substring("checkit_session=".length()))));
            try {
                assertTrue(application.clientAccess().canManage(firstClientId), "POST must register a manageable secured client object");
                assertTrue(application.clientAccess().canInspect(firstClientId));
                application.clientAccess().unregisterClient(firstClientId);
                assertFalse(application.clientAccess().canManage(firstClientId), "unregister must remove the secured object");
            } finally {
                application.authentication().unbind();
            }

            HttpResponse<String> accented = post(port, ClientController.PATH, admin, "{\"name\":\"Ähre & Co\"}");
            assertEquals(201, accented.statusCode(), accented.body());
            assertTrue(accented.headers().firstValue("Location").orElseThrow().contains("%20%26%20"));

            HttpResponse<String> duplicate = post(port, ClientController.PATH, admin, "{\"name\":\" zebra \"}");
            assertEquals(409, duplicate.statusCode(), duplicate.body());
            assertTrue(duplicate.body().contains("CLIENT_ALREADY_EXISTS"));
            assertTrue(duplicate.body().contains("NAME_TAKEN"));
            assertTrue(duplicate.body().contains("\"field\":\"name\""));

            HttpResponse<String> required = post(port, ClientController.PATH, admin, "{\"name\":\"\"}");
            assertEquals(422, required.statusCode(), required.body());
            assertTrue(required.body().contains("NAME_REQUIRED"));
            assertTrue(required.body().contains("\"field\":\"name\""));
            HttpResponse<String> tooLong = post(port, ClientController.PATH, admin,
                    "{\"name\":\"" + "x".repeat(101) + "\"}");
            assertEquals(422, tooLong.statusCode(), tooLong.body());
            assertTrue(tooLong.body().contains("NAME_TOO_LONG"));
            assertTrue(tooLong.body().contains("\"max\":100"));
            HttpResponse<String> invalid = post(port, ClientController.PATH, admin, "{\"name\":\"bad/name\"}");
            assertEquals(422, invalid.statusCode(), invalid.body());
            assertTrue(invalid.body().contains("NAME_INVALID"));
            assertTrue(invalid.body().contains("\"field\":\"name\""));

            HttpResponse<String> list = get(port, ClientController.PATH, admin);
            assertEquals(200, list.statusCode());
            assertTrue(list.body().indexOf("Ähre & Co") < list.body().indexOf("Zebra"), list.body());
            assertFalse(list.body().contains("\"id\""), list.body());
            assertEquals(2, countClients(database));

            String readerName = "directory_reader";
            createNonSeedAdministrator(database, application, admin);
            HttpResponse<String> readerClient = post(port, ClientController.PATH, admin, "{\"name\":\"Reader managed\"}");
            assertEquals(201, readerClient.statusCode(), readerClient.body());
            grantManagerRole(database, readerClientId(database), readerName);
            Session reader = login(port, readerName, USER_PASSWORD, null);
            assertTrue(reader.loginBody().contains("\"manageUsers\":false"), reader.loginBody());
            assertTrue(reader.loginBody().contains("\"manageClients\":false"), reader.loginBody());
            assertEquals(403, get(port, "/api/users", reader).statusCode());
            HttpResponse<String> deniedUserCreate = post(port, "/api/users", reader,
                    "{\"username\":\"reader-created\",\"initialPassword\":\"" + USER_PASSWORD + "\"}");
            assertEquals(403, deniedUserCreate.statusCode(), deniedUserCreate.body());
            assertEquals(403, get(port, ClientController.PATH, reader).statusCode());
            HttpResponse<String> denied = post(port, ClientController.PATH, reader, "{\"name\":\"Reader Forbidden\"}");
            assertEquals(403, denied.statusCode(), denied.body());
            assertEquals(3, countClients(database));

            HttpResponse<String> ordinaryCreated = post(port, "/api/users",
                    admin, "{\"username\":\"ordinary\",\"initialPassword\":\"" + USER_PASSWORD + "\"}");
            assertEquals(201, ordinaryCreated.statusCode(), ordinaryCreated.body());
            Session ordinary = login(port, "ordinary", USER_PASSWORD, null);
            assertEquals(204, changePassword(port, ordinary, USER_PASSWORD, "Changed-User-Password-4").statusCode());
            ordinary = login(port, "ordinary", "Changed-User-Password-4", null);
            assertTrue(ordinary.loginBody().contains("\"manageClients\":false"));
            assertEquals(403, get(port, ClientController.PATH, ordinary).statusCode());
            HttpResponse<String> forbiddenCreate = post(port, ClientController.PATH, ordinary, "{\"name\":\"Forbidden\"}");
            assertEquals(403, forbiddenCreate.statusCode());
            assertTrue(forbiddenCreate.body().contains("FORBIDDEN"));
            assertEquals(3, countClients(database));
        }
    }

    @Test
    void simultaneousCreatesProduceOneClientAndOneConflict() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (TestApplication application = TestApplication.started(settings(database))) {
            int port = application.httpPort();
            Session admin = admin(port);
            List<Integer> statuses = new ArrayList<>();
            try (var executor = Executors.newFixedThreadPool(2)) {
                var first = executor.submit(() -> post(port, ClientController.PATH, admin, "{\"name\":\"Acme\"}"));
                var second = executor.submit(() -> post(port, ClientController.PATH, admin, "{\"name\":\"ACME\"}"));
                statuses.add(first.get().statusCode());
                statuses.add(second.get().statusCode());
            }
            assertEquals(1, statuses.stream().filter(status -> status == 201).count(), statuses.toString());
            assertEquals(1, statuses.stream().filter(status -> status == 409).count(), statuses.toString());
            assertEquals(1, countClients(database));
        }
    }

    @Test
    void incompleteRightsBootstrapReturns503BeforeWritingClient() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (TestApplication application = TestApplication.started(settings(database))) {
            int port = application.httpPort();
            Session admin = admin(port);
            try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                    var statement = connection.createStatement()) {
                statement.execute("DROP TABLE authority_ref");
            }
            HttpResponse<String> response = post(port, ClientController.PATH, admin, "{\"name\":\"No client\"}");
            assertEquals(503, response.statusCode(), response.body());
            assertTrue(response.body().contains("RIGHTS_SETUP_UNAVAILABLE"));
            assertEquals(0, countClients(database));
        }
    }

    @Test
    void firstClientRequestRepairsUninitializedAuthorityConfiguration() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (TestApplication application = TestApplication.started(settings(database))) {
            int port = application.httpPort();
            Session admin = admin(port);
            try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                    var statement = connection.createStatement()) {
                statement.executeUpdate("DELETE FROM authority_ref");
            }
            HttpResponse<String> created = post(port, ClientController.PATH, admin, "{\"name\":\"Bootstrapped\"}");
            assertEquals(201, created.statusCode(), created.body());
            assertTrue(countAuthorityReferences(database) > 0);
            assertEquals(1, countClients(database));
        }
    }

    private static java.util.Map<String, String> settings(TestDatabase database) {
        return TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password());
    }

    private static Session admin(int port) throws Exception {
        Session initial = login(port, "security_admin", INITIAL_ADMIN_PASSWORD, null);
        assertEquals(204, changePassword(port, initial, INITIAL_ADMIN_PASSWORD, ADMIN_PASSWORD).statusCode());
        return login(port, "security_admin", ADMIN_PASSWORD, null);
    }

    private static Session login(int port, String username, String password, String oldCsrfCookie) throws Exception {
        HttpResponse<String> csrfSession = send(port, "GET", AuthController.SESSION_PATH, null, null, true);
        String csrfCookie = oldCsrfCookie == null ? cookie(csrfSession, "checkit_csrf") : oldCsrfCookie;
        String csrfToken = jsonValue(csrfSession.body(), "csrfToken");
        HttpResponse<String> response = send(port, "POST", AuthController.LOGIN_PATH,
                "{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}",
                new Session(csrfCookie, csrfToken, null, ""), true);
        assertEquals(200, response.statusCode(), response.body());
        return new Session(cookie(response, "checkit_csrf"), jsonValue(response.body(), "csrfToken"),
                cookie(response, "checkit_session"), response.body());
    }

    private static Session anonymousSession(int port) throws Exception {
        HttpResponse<String> response = send(port, "GET", AuthController.SESSION_PATH, null, null, true);
        return new Session(cookie(response, "checkit_csrf"), jsonValue(response.body(), "csrfToken"), null, "");
    }

    private static HttpResponse<String> changePassword(int port, Session session, String oldPassword, String newPassword)
            throws Exception {
        return post(port, AuthController.PASSWORD_PATH, session,
                "{\"currentPassword\":\"" + oldPassword + "\",\"newPassword\":\"" + newPassword + "\"}");
    }

    private static HttpResponse<String> get(int port, String path, Session session) throws Exception {
        return send(port, "GET", path, null, session, true);
    }

    private static HttpResponse<String> post(int port, String path, Session session, String body) throws Exception {
        return send(port, "POST", path, body, session, true);
    }

    private static HttpResponse<String> postWithoutCsrf(int port, String path, Session session, String body) throws Exception {
        return send(port, "POST", path, body, new Session(session.csrfCookie(), null, session.sessionCookie(), ""), false);
    }

    private static HttpResponse<String> send(int port, String method, String path, String body, Session session,
            boolean includeCsrf) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .timeout(Duration.ofSeconds(30));
        if (session != null) {
            request.header("Cookie", session.csrfCookie()
                    + (session.sessionCookie() == null ? "" : "; " + session.sessionCookie()));
            if (includeCsrf && session.token() != null) request.header("X-CSRF-Token", session.token());
        }
        if (method.equals("POST")) {
            request.header("Origin", "http://localhost:18081").header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body));
        } else request.GET();
        return HTTP.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static long countClients(TestDatabase database) throws Exception {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.createStatement(); var row = statement.executeQuery("SELECT count(*) FROM client")) {
            row.next();
            return row.getLong(1);
        }
    }

    private static long clientId(TestDatabase database, String name) throws Exception {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT id FROM client WHERE name = ?")) {
            statement.setString(1, name);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new AssertionError("Expected test client was not persisted");
                return row.getLong(1);
            }
        }
    }

    private static void createNonSeedAdministrator(TestDatabase database, TestApplication application, Session admin) throws Exception {
        assertTrue(application.authentication().bind(new SessionToken(admin.sessionCookie().substring("checkit_session=".length()))));
        try {
            application.clientAccess().ensureAuthorities();
        } finally {
            application.authentication().unbind();
        }
        try (var pool = new com.zaxxer.hikari.HikariDataSource(hikari(database))) {
            var resolver = new JdbcBusinessObjectResolver(new JdbcClientExistence(
                    new de.oopexpert.checkit.ResolverDataSourcePort() {
                        @Override public javax.sql.DataSource dataSource() { return pool; }
                    }));
            var assembly = SecurityAssembly.create(SecurityConfig.defaults()
                    .withInitialAdminPassword(ADMIN_PASSWORD)
                    .withDataSource(pool, resolver)
                    .withPasswordHasher(new de.oopexpert.checkit.support.TestPasswordHasher()));
            var security = assembly.useCase();
            security.login(new LoginCommand("security_admin", ADMIN_PASSWORD));
            var user = security.createUser(new CreateUserCommand("directory_reader", USER_PASSWORD));
            var role = security.getRoles().stream().filter(item -> item.name().equals("CheckIt User Directory Reader"))
                    .findFirst().orElseThrow();
            security.grantPermission(new GrantPermissionCommand(SubjectId.of(user.id()), role.authorityId(), assembly.rootTarget()));
            var userRead = security.getRights().stream()
                    .filter(right -> right.name().equals(SecurityAction.USER_READ.rightName())).findFirst().orElseThrow();
            assertTrue(security.hasPermission(SubjectId.of(user.id()), userRead.authorityId(), assembly.rootTarget()),
                    "test fixture must create a non-admin with USER_READ at root");
            security.logout();
        }
    }

    private static void grantAdministratorClientRights(TestDatabase database, long clientId) {
        try (var pool = new com.zaxxer.hikari.HikariDataSource(hikari(database))) {
            var resolver = new JdbcBusinessObjectResolver(new JdbcClientExistence(
                    new de.oopexpert.checkit.ResolverDataSourcePort() {
                        @Override public javax.sql.DataSource dataSource() { return pool; }
                    }));
            var assembly = SecurityAssembly.create(SecurityConfig.defaults()
                    .withInitialAdminPassword(ADMIN_PASSWORD)
                    .withDataSource(pool, resolver)
                    .withPasswordHasher(new de.oopexpert.checkit.support.TestPasswordHasher()));
            var security = assembly.useCase();
            security.login(new LoginCommand("security_admin", ADMIN_PASSWORD));
            var manager = security.getRoles().stream().filter(role -> role.name().equals("CheckIt Manager"))
                    .findFirst().orElseThrow();
            security.grantPermission(new GrantPermissionCommand(
                    SubjectId.of(security.currentLogin().orElseThrow().userId()), manager.authorityId(),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(clientId, ClientSecuredObject.class.getName())));
            security.logout();
        }
    }

    private static void grantManagerRole(TestDatabase database, long clientId, String username) {
        try (var pool = new com.zaxxer.hikari.HikariDataSource(hikari(database))) {
            var resolver = new JdbcBusinessObjectResolver(new JdbcClientExistence(
                    new de.oopexpert.checkit.ResolverDataSourcePort() {
                        @Override public javax.sql.DataSource dataSource() { return pool; }
                    }));
            var assembly = SecurityAssembly.create(SecurityConfig.defaults()
                    .withInitialAdminPassword(ADMIN_PASSWORD)
                    .withDataSource(pool, resolver)
                    .withPasswordHasher(new de.oopexpert.checkit.support.TestPasswordHasher()));
            var security = assembly.useCase();
            security.login(new LoginCommand("security_admin", ADMIN_PASSWORD));
            var user = security.getUsers().stream().filter(candidate -> candidate.name().equals(username))
                    .findFirst().orElseThrow();
            var manager = security.getRoles().stream().filter(role -> role.name().equals("CheckIt Manager"))
                    .findFirst().orElseThrow();
            security.grantPermission(new GrantPermissionCommand(SubjectId.of(user.id()), manager.authorityId(),
                    new de.oopexpert.security.domain.model.ids.SecuredObjectId(
                            clientId, ClientSecuredObject.class.getName())));
            security.logout();
        }
    }

    private static long readerClientId(TestDatabase database) throws Exception {
        return clientId(database, "Reader managed");
    }

    private static com.zaxxer.hikari.HikariConfig hikari(TestDatabase database) {
        var config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(4);
        config.setMinimumIdle(0);
        return config;
    }

    private static long countAuthorityReferences(TestDatabase database) throws Exception {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.createStatement();
                var row = statement.executeQuery("SELECT count(*) FROM authority_ref")) {
            row.next();
            return row.getLong(1);
        }
    }

    private static String jsonValue(String json, String key) {
        return json.split("\\\"" + key + "\\\":\\\"")[1].split("\\\"")[0];
    }

    private static String cookie(HttpResponse<String> response, String name) {
        return response.headers().allValues("set-cookie").stream()
                .filter(value -> value.startsWith(name + "=") && !value.startsWith(name + "=;"))
                .map(value -> value.substring(0, value.indexOf(';')))
                .reduce((first, second) -> second).orElseThrow();
    }

    private record Session(String csrfCookie, String token, String sessionCookie, String loginBody) { }
}
