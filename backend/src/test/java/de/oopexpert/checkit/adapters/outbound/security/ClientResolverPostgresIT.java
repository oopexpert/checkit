package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertEquals;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import de.oopexpert.checkit.ClientExistencePort;
import de.oopexpert.checkit.ResolverDataSourcePort;
import de.oopexpert.checkit.adapters.outbound.persistence.JdbcClientExistence;
import de.oopexpert.security.bootstrap.SecurityAssembly;
import de.oopexpert.security.bootstrap.SecurityConfig;
import de.oopexpert.security.domain.model.ids.SubjectId;
import de.oopexpert.security.ports.inbound.command.ChangeOwnPasswordCommand;
import de.oopexpert.security.ports.inbound.command.CreateRightCommand;
import de.oopexpert.security.ports.inbound.command.LoginCommand;
import de.oopexpert.security.ports.inbound.command.GrantPermissionCommand;
import de.oopexpert.security.ports.inbound.command.RegisterSecuredObjectCommand;
import de.oopexpert.security.ports.inbound.command.UnregisterSecuredObjectCommand;
import de.oopexpert.security.ports.inbound.command.SetAllowedAuthoritiesCommand;
import de.oopexpert.security.domain.model.ids.AuthorityId;
import de.oopexpert.security.domain.model.ids.SecuredObjectId;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import java.util.List;

@Tag("integration")
class ClientResolverPostgresIT {
    private static final String INITIAL = "Initial-Admin-Password-1";
    private static final String CHANGED = "Changed-Admin-Password-2";
    private static final long CLIENT_ID = 42;

    @Test void resolverSupportsPermissionChecksAndDoesNotResolveMissingTenants() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (HikariDataSource libraryPool = pool(database, "security-test");
                HikariDataSource resolverPool = pool(database, "resolver-test")) {
            Flyway.configure().dataSource(libraryPool).locations("classpath:db/migration").load().migrate();
            try (var connection = resolverPool.getConnection(); var statement = connection.createStatement()) {
                statement.executeUpdate("INSERT INTO client (id, name, name_key, created_by, updated_by) "
                        + "OVERRIDING SYSTEM VALUE VALUES (" + CLIENT_ID + ", 'Acme', 'acme', 'security_admin', 'security_admin')");
                statement.executeUpdate("INSERT INTO check_schema (client_id, created_by, updated_by) "
                        + "VALUES (" + CLIENT_ID + ", 'security_admin', 'security_admin')");
            }
            ClientExistencePort exists = new JdbcClientExistence(new ResolverDataSourcePort() {
                @Override public javax.sql.DataSource dataSource() { return resolverPool; }
            });
            var resolver = new JdbcBusinessObjectResolver(exists);
            SecurityAssembly assembly = SecurityAssembly.create(SecurityConfig.defaults()
                    .withInitialAdminPassword(INITIAL).withDataSource(libraryPool, resolver)
                    .withPasswordHasher(new de.oopexpert.checkit.support.TestPasswordHasher()));
            var security = assembly.useCase();
            security.login(new LoginCommand("security_admin", INITIAL));
            security.changeOwnPassword(new ChangeOwnPasswordCommand(INITIAL, CHANGED));
            var right = security.createRight(new CreateRightCommand("RESOLVER_TEST_RIGHT"));
            var target = new ClientSecuredObject(CLIENT_ID);
            security.registerSecuredObject(new RegisterSecuredObjectCommand(target));
            security.setAllowedAuthorities(new SetAllowedAuthoritiesCommand(ClientSecuredObject.class.getName(),
                    java.util.Set.of(right.authorityId())));
            var userId = security.currentLogin().orElseThrow().userId();
            var targetId = new SecuredObjectId(CLIENT_ID, ClientSecuredObject.class.getName());
            security.grantPermission(new GrantPermissionCommand(SubjectId.of(userId), right.authorityId(), targetId));
            assertTrue(security.hasPermission(SubjectId.of(userId), right.authorityId(), targetId));
            assertTrue(exists.exists(CLIENT_ID));
            assertEquals(List.of(CLIENT_ID), exists.allIds());

            security.unregisterSecuredObject(new UnregisterSecuredObjectCommand(
                    new SecuredObjectId(CLIENT_ID, ClientSecuredObject.class.getName())));
            try (var connection = resolverPool.getConnection(); var statement = connection.createStatement()) {
                statement.executeUpdate("DELETE FROM check_schema WHERE client_id = " + CLIENT_ID);
                statement.executeUpdate("DELETE FROM client WHERE id = " + CLIENT_ID);
            }
            assertFalse(resolver.resolve(new SecuredObjectId(CLIENT_ID, ClientSecuredObject.class.getName())).isPresent());
            assertFalse(exists.exists(CLIENT_ID + 1));
            assertFalse(exists.exists(CLIENT_ID));
            assertFalse(security.hasPermission(SubjectId.of(userId), right.authorityId(), targetId));
            security.logout();
        }
    }

    private static HikariDataSource pool(TestDatabase database, String name) {
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(2);
        config.setPoolName(name);
        config.setMinimumIdle(0);
        return new HikariDataSource(config);
    }
}
