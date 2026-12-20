package de.oopexpert.checkit.adapters.outbound.security;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import de.oopexpert.checkit.AuthorityRefPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.adapters.outbound.persistence.JdbcAuthorityRefRepository;
import de.oopexpert.checkit.domain.client.AuthorityReference;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import de.oopexpert.security.bootstrap.SecurityConfig;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/**
 * PostgreSQL contract for assignment, reader-count reconciliation and partial-failure recovery through the production
 * adapter; an InMemory fake cannot establish database-backed permission resolution or persisted grants.
 */
@Tag("integration")
class LibraryClientAssignmentPostgresContractIT extends LibraryClientAssignmentContractTest {
    private TestDatabase database;
    private HikariDataSource dataSource;
    private JdbcAuthorityRefRepository authorityRepository;

    @Override protected SecurityConfig securityConfig() {
        return defaultSecurityConfig().withDataSource(dataSource,
                id -> id.typeId().equals(CLIENT_TYPE) && clients.containsKey(id.id())
                        ? java.util.Optional.of(clients.get(id.id())) : java.util.Optional.empty());
    }

    @Override protected void initializeFixturePersistence() {
        if (database == null) database = SharedPostgres.newDatabase();
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(4);
        dataSource = new HikariDataSource(config);
        var flyway = org.flywaydb.core.Flyway.configure().dataSource(dataSource)
                .locations("classpath:db/migration").validateOnMigrate(true).cleanDisabled(false).load();
        flyway.clean();
        flyway.migrate();
        authorityRepository = new JdbcAuthorityRefRepository(new DataSourcePort() {
            @Override public javax.sql.DataSource dataSource() { return dataSource; }
        });
    }

    @Override protected AuthorityRefPort createAuthorityRefPort() { return authorityRepository; }
    @Override protected Map<String, AuthorityReference> storedAuthorityReferences() { return authorityRepository.findAll(); }
    @Override protected boolean supportsRestart() { return true; }

    @Override protected void afterAssignmentFixtureClosed() {
        if (dataSource != null) dataSource.close();
        dataSource = null;
        authorityRepository = null;
    }

    @Test
    void administratorQueriesHideTechnicalAccountAndDetectAdministrators() {
        admin(() -> {
            assertEquals(Set.of(ADMIN), assignments.administrators());
            assertTrue(assignments.userExists(ADMIN));
            assertFalse(assignments.listUsernames().contains(ADMIN));
            assertTrue(assignments.listUsernames().contains("manager_a"));
        });
    }


}
