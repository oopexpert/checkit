package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.Check;
import de.oopexpert.checkit.domain.CheckIdInUseException;
import de.oopexpert.checkit.domain.CheckScope;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.ProfileNotReleasedException;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** PostgreSQL-Risiko: UUID-Unique-Wettlauf, tenant-scoped SQL und feste FK-Verknuepfung auf eine Profilversion. */
@Tag("integration")
class CheckRepositoryIT {
    private static TestDatabase database;
    private static com.zaxxer.hikari.HikariDataSource pool;
    private static JdbcCheckRepository repository;

    @BeforeAll
    static void startDatabase() {
        database = SharedPostgres.newDatabase();
        var config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(8);
        config.addDataSourceProperty("ApplicationName", "checkit-check-repository-it");
        pool = new com.zaxxer.hikari.HikariDataSource(config);
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").load().migrate();
        repository = new JdbcCheckRepository(source());
    }

    @AfterAll
    static void closeDatabase() { if (pool != null) pool.close(); }

    @Test
    void createIsIdempotentAndScopedToClientAndOwner() throws Exception {
        Fixture fixture = fixture("check-create");
        UUID id = UUID.randomUUID();
        CheckScope owner = new CheckScope(fixture.clientId(), "inspector");
        Check created = repository.putWithStatus(owner, id, fixture.profileId(), "inspector").check();
        Check repeated = repository.putWithStatus(owner, id, fixture.profileId(), "inspector").check();
        assertEquals(created, repeated, "Wiederholung gibt denselben Check zurueck");
        assertEquals(1, countForClient(fixture.clientId()));
        CheckIdInUseException otherOwner = assertThrows(CheckIdInUseException.class,
                () -> repository.putWithStatus(new CheckScope(fixture.clientId(), "other"), id, fixture.profileId(), "other"));
        assertEquals("CHECK_ID_IN_USE", otherOwner.getMessage());

        long otherProfile = createProfile(fixture.schemaId(), "Second Profile", "second-profile", fixture.schemaReleaseId());
        assertThrows(CheckIdInUseException.class, () -> repository.putWithStatus(owner, id, otherProfile, "inspector"));
        CheckScope foreignTenant = new CheckScope(fixture.otherClientId(), "inspector");
        assertTrue(repository.find(foreignTenant, id).isEmpty(), "fremder Mandant sieht die UUID nicht");
        assertTrue(repository.list(new CheckScope(fixture.otherClientId(), null)).isEmpty(), "fremder Mandant sieht keine Pruefung");
        assertThrows(CheckIdInUseException.class, () -> repository.putWithStatus(foreignTenant, id,
                fixture.otherProfileId(), "inspector"));
        assertEquals(0, countForClient(fixture.otherClientId()), "globale UUID verhindert zweite Zeile im anderen Mandanten");
        assertThrows(NotFoundException.class, () -> repository.putWithStatus(foreignTenant, UUID.randomUUID(), fixture.profileId(), "inspector"));
        assertEquals(1, countForClient(fixture.clientId()), "fremder Mandant legt keine zweite Zeile an");

        UUID raceId = UUID.randomUUID();
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> repository.putWithStatus(owner, raceId, fixture.profileId(), "inspector").check());
            var second = executor.submit(() -> repository.putWithStatus(owner, raceId, fixture.profileId(), "inspector").check());
            assertEquals(first.get(8, TimeUnit.SECONDS), second.get(8, TimeUnit.SECONDS));
        }
        assertEquals(2, countForClient(fixture.clientId()), "zwei Anfragen mit derselben UUID ergeben eine Zeile");
        assertThrows(NotFoundException.class, () -> repository.putWithStatus(foreignTenant, UUID.randomUUID(), fixture.profileId(), "inspector"));
        assertThrows(ProfileNotReleasedException.class, () -> repository.putWithStatus(owner, UUID.randomUUID(), fixture.unreleasedProfileId(), "inspector"));
    }

    @Test
    void listShowsOnlyOwnForInspectorAndAllForManager() throws Exception {
        Fixture fixture = fixture("check-list");
        UUID annaCheck = UUID.randomUUID();
        UUID secondAnnaCheck = UUID.randomUUID();
        UUID benCheck = UUID.randomUUID();
        repository.putWithStatus(new CheckScope(fixture.clientId(), "anna"), annaCheck, fixture.profileId(), "anna");
        repository.putWithStatus(new CheckScope(fixture.clientId(), "anna"), secondAnnaCheck, fixture.profileId(), "anna");
        repository.putWithStatus(new CheckScope(fixture.clientId(), "ben"), benCheck, fixture.profileId(), "ben");

        List<Check> inspectorChecks = repository.list(new CheckScope(fixture.clientId(), "anna"));
        assertEquals(2, inspectorChecks.size(), "Pruefer sieht fremde Pruefung nicht");
        assertTrue(inspectorChecks.stream().allMatch(check -> check.createdBy().equals("anna")));
        assertEquals(3, repository.list(new CheckScope(fixture.clientId(), null)).size(), "Manager sieht alle Pruefungen");
        assertTrue(repository.find(new CheckScope(fixture.clientId(), "anna"), benCheck).isEmpty(), "Pruefer liest fremde Pruefung nicht");
        assertTrue(repository.find(new CheckScope(fixture.clientId(), "anna"), annaCheck).isPresent());
        assertTrue(repository.list(new CheckScope(fixture.otherClientId(), null)).isEmpty(), "fremder Mandant sieht keine Pruefung");
    }

    @Test
    void checkPointsToVersionOfProfileAtCreationTime() throws Exception {
        Fixture fixture = fixture("check-version");
        UUID id = UUID.randomUUID();
        Check created = repository.putWithStatus(new CheckScope(fixture.clientId(), "inspector"), id, fixture.profileId(), "inspector").check();
        insertProfileRelease(fixture.profileId(), fixture.schemaId(), fixture.schemaReleaseId(), 2, "Profile v2");
        Check found = repository.find(new CheckScope(fixture.clientId(), null), id).orElseThrow();
        assertEquals(1, created.releaseNumber());
        assertEquals("Profile v1", found.profile());
        assertEquals(1, found.releaseNumber(), "Pruefung bleibt auf der beim Anlegen aktuellen Freigabe");
    }

    private static Fixture fixture(String suffix) throws SQLException {
        long client = new JdbcClientRepository(source()).create(suffix, ClientName.lookupKey(suffix), "check_it").id();
        long otherClient = new JdbcClientRepository(source()).create(suffix + "-other", ClientName.lookupKey(suffix + "-other"), "check_it").id();
        long schema = schemaId(client);
        long otherSchema = schemaId(otherClient);
        long schemaRelease = insertId("INSERT INTO schema_release(check_schema_id,content_digest,created_by) VALUES(?, ?, 'it') RETURNING id",
                schema, "0".repeat(64));
        long profile = createProfile(schema, "Profile v1", "profile-v1", schemaRelease);
        long otherSchemaRelease = insertId("INSERT INTO schema_release(check_schema_id,content_digest,created_by) VALUES(?, ?, 'it') RETURNING id",
                otherSchema, "2".repeat(64));
        long otherProfile = createProfile(otherSchema, "Other Profile", "other-profile", otherSchemaRelease);
        long unreleased = insertId("INSERT INTO check_profile(check_schema_id,name,name_key,created_by,updated_by) VALUES(?, ?, ?, 'it', 'it') RETURNING id",
                schema, "Unreleased", "unreleased");
        return new Fixture(client, otherClient, schema, schemaRelease, profile, otherProfile, unreleased);
    }

    private static long createProfile(long schemaId, String name, String nameKey, long schemaReleaseId) throws SQLException {
        long profile = insertId("INSERT INTO check_profile(check_schema_id,name,name_key,created_by,updated_by) VALUES(?, ?, ?, 'it', 'it') RETURNING id",
                schemaId, name, nameKey);
        insertProfileRelease(profile, schemaId, schemaReleaseId, 1, name);
        return profile;
    }

    private static void insertProfileRelease(long profileId, long schemaId, long schemaReleaseId, int number, String name) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO profile_release(check_schema_id,schema_release_id,origin_profile_id,release_number,name,content_digest,released_by) "
                        + "VALUES(?,?,?,? ,? ,?, 'it')")) {
            statement.setLong(1, schemaId);
            statement.setLong(2, schemaReleaseId);
            statement.setLong(3, profileId);
            statement.setInt(4, number);
            statement.setString(5, name);
            statement.setString(6, "1".repeat(64));
            statement.executeUpdate();
        }
    }

    private static long countForClient(long clientId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement("SELECT count(*) FROM check_record WHERE client_id=?")) {
            statement.setLong(1, clientId);
            try (var rows = statement.executeQuery()) { rows.next(); return rows.getLong(1); }
        }
    }

    private static long schemaId(long clientId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement("SELECT id FROM check_schema WHERE client_id=?")) {
            statement.setLong(1, clientId);
            try (var rows = statement.executeQuery()) { rows.next(); return rows.getLong(1); }
        }
    }

    private static long insertId(String sql, Object... values) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            for (int i = 0; i < values.length; i++) statement.setObject(i + 1, values[i]);
            try (var rows = statement.executeQuery()) { rows.next(); return rows.getLong(1); }
        }
    }

    private static DataSourcePort source() { return new DataSourcePort() { @Override public DataSource dataSource() { return pool; } }; }

    private record Fixture(long clientId, long otherClientId, long schemaId, long schemaReleaseId, long profileId,
            long otherProfileId, long unreleasedProfileId) { }
}
