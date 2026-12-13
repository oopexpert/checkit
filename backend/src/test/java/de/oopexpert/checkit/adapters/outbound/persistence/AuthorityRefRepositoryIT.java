package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.client.AuthorityReference;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestApplication;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("integration")
class AuthorityRefRepositoryIT {

    @Test
    void holdsOnlyTheFiveReferences() throws Exception {
        var database = SharedPostgres.newDatabase();
        try (TestApplication ignored = TestApplication.started(TestApplication.settingsFor(
                database.jdbcUrl(), database.user(), database.password()));
                HikariDataSource pool = pool(database.jdbcUrl(), database.user(), database.password())) {
            JdbcAuthorityRefRepository repository = new JdbcAuthorityRefRepository(dataSource(pool));
            var five = java.util.Map.of(
                    "RIGHT_INSPECT", new AuthorityReference("RIGHT", 1),
                    "RIGHT_MANAGE", new AuthorityReference("RIGHT", 2),
                    "ROLE_INSPECTOR", new AuthorityReference("ROLE", 3),
                    "ROLE_MANAGER", new AuthorityReference("ROLE", 4),
                    "ROLE_USER_DIRECTORY_READER", new AuthorityReference("ROLE", 5));

            repository.complete(five);

            assertEquals(five, repository.findAll());
        }
    }

    @Test
    void rejectsUnknownAuthorityType() throws Exception {
        var database = SharedPostgres.newDatabase();
        try (TestApplication ignored = TestApplication.started(TestApplication.settingsFor(
                database.jdbcUrl(), database.user(), database.password()));
                HikariDataSource pool = pool(database.jdbcUrl(), database.user(), database.password());
                var connection = pool.getConnection();
                var statement = connection.prepareStatement(
                        "INSERT INTO authority_ref (symbolic_name, authority_type, authority_id) VALUES (?, ?, ?)")) {
            statement.setString(1, "INVALID");
            statement.setString(2, "UNKNOWN");
            statement.setLong(3, 10);
            assertThrows(java.sql.SQLException.class, statement::executeUpdate);
        }
    }

    private static HikariDataSource pool(String url, String user, String password) {
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl(url);
        config.setUsername(user);
        config.setPassword(password);
        config.setMaximumPoolSize(2);
        return new HikariDataSource(config);
    }

    private static DataSourcePort dataSource(HikariDataSource pool) {
        return new DataSourcePort() {
            @Override public javax.sql.DataSource dataSource() { return pool; }
        };
    }
}
