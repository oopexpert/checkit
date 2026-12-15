package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertTrue;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import de.oopexpert.security.bootstrap.SecurityAssembly;
import de.oopexpert.security.bootstrap.SecurityConfig;
import de.oopexpert.security.ports.inbound.SecurityUseCase;
import de.oopexpert.security.ports.inbound.command.CreateUserCommand;
import de.oopexpert.security.ports.inbound.command.LoginCommand;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Optional;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** Sicherheitsbibliothek bei NEUER Nutzungsart: echter Hasher ueber withPasswordHasher; belegt das Rehash-Sicherheitsnetz mit echter PostgreSQL. */
@Tag("integration")
class PasswordHasherRehashPostgresIT {

    private static final String INITIAL_PASSWORD = "Dummy-Initial-Admin-Password-1";
    private static final String ADMIN_PASSWORD = "Dummy-Changed-Admin-Password-2";
    private static final String USERNAME = "rehash_user";
    private static final String USER_PASSWORD = "Dummy-Rehash-User-Password-3";

    @Test
    void standardHasherRaisesReducedHashAfterSuccessfulLogin() throws Exception {
        TestDatabase database = SharedPostgres.newDatabase();
        try (HikariDataSource pool = pool(database, "rehash-upgrade")) {
            SecurityUseCase reduced = createAssembly(pool, new ReducedStrengthPbkdf2PasswordHasher(1000)).useCase();
            createUser(reduced);
            assertTrue(storedHash(pool).startsWith("pbkdf2$1000$"));
            reduced.logout();

            SecurityUseCase standard = createAssembly(pool, null).useCase();
            standard.login(new LoginCommand(USERNAME, USER_PASSWORD));

            assertTrue(storedHash(pool).startsWith("pbkdf2$600000$"));
        }
    }

    private static SecurityAssembly createAssembly(HikariDataSource pool,
            ReducedStrengthPbkdf2PasswordHasher hasher) {
        SecurityConfig config = SecurityConfig.defaults().withInitialAdminPassword(INITIAL_PASSWORD)
                .withDataSource(pool, ignored -> Optional.empty());
        if (hasher != null) {
            config = config.withPasswordHasher(hasher);
        }
        return SecurityAssembly.create(config);
    }

    private static void createUser(SecurityUseCase security) {
        security.login(new LoginCommand("security_admin", INITIAL_PASSWORD));
        security.changeOwnPassword(new de.oopexpert.security.ports.inbound.command.ChangeOwnPasswordCommand(
                INITIAL_PASSWORD, ADMIN_PASSWORD));
        security.createUser(new CreateUserCommand(USERNAME, USER_PASSWORD));
    }

    private static String storedHash(HikariDataSource pool) throws SQLException {
        try (Connection connection = pool.getConnection();
                PreparedStatement statement = connection.prepareStatement(
                        "SELECT password_hash FROM sec_users WHERE name = ?")) {
            statement.setString(1, USERNAME);
            try (ResultSet result = statement.executeQuery()) {
                if (!result.next()) {
                    throw new AssertionError("Testbenutzer fehlt in der Security-Datenbank");
                }
                return result.getString("password_hash");
            }
        }
    }

    private static HikariDataSource pool(TestDatabase database, String name) {
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(2);
        config.setMinimumIdle(0);
        config.setPoolName(name);
        return new HikariDataSource(config);
    }
}
