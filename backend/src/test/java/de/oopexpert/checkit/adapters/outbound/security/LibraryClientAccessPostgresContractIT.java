package de.oopexpert.checkit.adapters.outbound.security;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.AuthorityRefPort;
import de.oopexpert.checkit.adapters.outbound.persistence.JdbcAuthorityRefRepository;
import org.flywaydb.core.Flyway;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.domain.client.AuthorityReference;
import de.oopexpert.security.bootstrap.SecurityAssembly;
import de.oopexpert.security.bootstrap.SecurityConfig;
import java.util.Map;
import org.junit.jupiter.api.Tag;

/** Altzustandmigration und Wiederanlauf gegen persistierte Berechtigungen; ein Fake kann Transitivitaet und Store-Verhalten nicht belegen. */
@Tag("integration")
class LibraryClientAccessPostgresContractIT extends LibraryClientAccessContractTest {
    private HikariDataSource dataSource;
    private JdbcAuthorityRefRepository authorityRepository;
    private de.oopexpert.checkit.support.TestDatabase database;

    @Override
    protected SecurityConfig securityConfig() {
        return defaultSecurityConfig().withDataSource(dataSource,
                id -> id.typeId().equals(CLIENT_TYPE) && clients.containsKey(id.id())
                        ? java.util.Optional.of(clients.get(id.id())) : java.util.Optional.empty());
    }

    @Override
    protected void initializePersistence() {
        if (database == null) database = SharedPostgres.newDatabase();
        HikariConfig hikari = new HikariConfig();
        hikari.setJdbcUrl(database.jdbcUrl());
        hikari.setUsername(database.user());
        hikari.setPassword(database.password());
        hikari.setMaximumPoolSize(4);
        dataSource = new HikariDataSource(hikari);
        Flyway flyway = Flyway.configure().dataSource(dataSource).locations("classpath:db/migration")
                .validateOnMigrate(true).cleanDisabled(false).load();
        flyway.clean();
        flyway.migrate();
        authorityRepository = repository();
    }

    @Override
    protected boolean supportsRestart() { return true; }

    @Override
    protected AuthorityRefPort createAuthorityRefPort() {
        return authorityRepository;
    }

    @Override
    protected Map<String, AuthorityReference> storedAuthorityReferences() { return authorityRepository.findAll(); }

    @Override
    protected void clearAuthorityReferences() {
        authorityRepository.complete(Map.of());
    }

    @Override
    protected void clearAuthorityReferencesForTest() { authorityRepository.complete(Map.of()); }

    private JdbcAuthorityRefRepository repository() {
        return new JdbcAuthorityRefRepository(new DataSourcePort() {
            @Override public javax.sql.DataSource dataSource() { return dataSource; }
        });
    }

    @org.junit.jupiter.api.AfterEach
    @Override
    protected void afterTestFixturesClosed() {
        if (dataSource != null) dataSource.close();
        dataSource = null;
        authorityRepository = null;
    }
}
