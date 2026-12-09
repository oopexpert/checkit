package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.QualityElementTypeRepositoryPort;
import de.oopexpert.checkit.domain.CheckProfileAlreadyExistsException;
import de.oopexpert.checkit.domain.CheckProfileName;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.QualityElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.QualityElementTypeName;
import de.oopexpert.checkit.domain.VersionConflictException;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** PostgreSQL belegt den UNIQUE-Race (23505) und Mandantenfilter der Profil-SQL; ein Fake kann beides nicht belegen. */
@Tag("integration")
class CheckProfileRepositoryIT {
    private static TestDatabase database;
    private static com.zaxxer.hikari.HikariDataSource pool;
    private static CheckProfileRepositoryPort repository;
    private static QualityElementTypeRepositoryPort qualityElementTypes;

    @BeforeAll
    static void startDatabase() {
        database = SharedPostgres.newDatabase();
        var config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(6);
        pool = new com.zaxxer.hikari.HikariDataSource(config);
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").load().migrate();
        repository = new JdbcCheckProfileRepository(source());
        qualityElementTypes = new JdbcQualityElementTypeRepository(source());
    }

    @AfterAll
    static void closeDatabase() { if (pool != null) pool.close(); }

    @Test
    void concurrentSameNameCreatesExactlyOneProfile() throws Exception {
        long client = createClient("profile-race");
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger created = new AtomicInteger();
        AtomicInteger conflicts = new AtomicInteger();
        AtomicInteger unexpected = new AtomicInteger();
        try (var executor = Executors.newFixedThreadPool(2)) {
            var one = executor.submit(() -> tryCreate(client, "Standard", start, created, conflicts, unexpected));
            var two = executor.submit(() -> tryCreate(client, "Standard", start, created, conflicts, unexpected));
            start.countDown();
            one.get();
            two.get();
        }
        assertEquals(1, created.get());
        assertEquals(1, conflicts.get());
        assertEquals(0, unexpected.get());
        assertEquals(1, repository.findAllByClient(client).size());
        assertThrows(CheckProfileAlreadyExistsException.class,
                () -> repository.create(client, CheckProfileName.from("STANDARD"), "duplicate_actor"));
        assertThrows(CheckProfileAlreadyExistsException.class,
                () -> repository.create(client, CheckProfileName.from(" standard "), "duplicate_actor"));

        var profile = repository.findAllByClient(client).getFirst();
        CountDownLatch renameStart = new CountDownLatch(1);
        AtomicInteger renamed = new AtomicInteger();
        AtomicInteger stale = new AtomicInteger();
        AtomicInteger renameUnexpected = new AtomicInteger();
        try (var executor = Executors.newFixedThreadPool(2)) {
            var oneRename = executor.submit(() -> tryRename(client, profile.id(), "Renamed One", profile.version(), renameStart,
                    renamed, stale, renameUnexpected));
            var twoRename = executor.submit(() -> tryRename(client, profile.id(), "Renamed Two", profile.version(), renameStart,
                    renamed, stale, renameUnexpected));
            renameStart.countDown();
            oneRename.get();
            twoRename.get();
        }
        assertEquals(1, renamed.get(), "genau eine Umbenennung mit derselben Version gewinnt");
        assertEquals(1, stale.get(), "die zweite Umbenennung erkennt die veraltete Version");
        assertEquals(0, renameUnexpected.get());
        assertEquals(1, repository.findAllByClient(client).getFirst().version());
    }

    @Test
    void listAndLookupAreClientScopedAndStampedFromTheSchema() throws SQLException {
        long first = createClient("profile-scope-first");
        long second = createClient("profile-scope-second");
        var firstProfile = repository.create(first, CheckProfileName.from("First Profile"), "profile_actor");
        var secondProfile = repository.create(second, CheckProfileName.from("Second Profile"), "profile_actor");
        var sharedNameFirst = repository.create(first, CheckProfileName.from("Standard"), "first_actor");
        var sharedNameSecond = repository.create(second, CheckProfileName.from("STANDARD"), "second_actor");

        assertTrue(repository.findAllByClient(first).stream().noneMatch(profile -> profile.id() == secondProfile.id()),
                "fremdes Profil darf in der Liste nicht erscheinen");
        assertTrue(repository.findAllByClient(second).stream().noneMatch(profile -> profile.id() == firstProfile.id()),
                "fremdes Profil darf in der Liste nicht erscheinen");
        assertEquals(2, repository.findAllByClient(first).size());
        assertEquals(2, repository.findAllByClient(second).size());
        assertTrue(repository.findByNameKey(first, CheckProfileName.from("Second Profile").key()).isEmpty(),
                "fremder Name darf bei der Auflösung nicht erscheinen");
        assertTrue(repository.findByNameKey(second, CheckProfileName.from("First Profile").key()).isEmpty(),
                "fremder Name darf bei der Auflösung nicht erscheinen");
        assertEquals(sharedNameFirst, repository.findByNameKey(first, sharedNameFirst.name().key()).orElseThrow());
        assertEquals(sharedNameSecond, repository.findByNameKey(second, sharedNameSecond.name().key()).orElseThrow());
        assertEquals(0, sharedNameFirst.version());
        assertEquals(0, sharedNameSecond.version());
        assertStampsAndSchema(first, sharedNameFirst.id(), "first_actor");
        assertStampsAndSchema(second, sharedNameSecond.id(), "second_actor");

        CheckProfileName unknownClientName = CheckProfileName.from("Missing Schema Profile");
        NotFoundException missingClient = assertThrows(NotFoundException.class,
                () -> repository.create(Long.MAX_VALUE, unknownClientName, "profile_actor"));
        assertEquals("CLIENT_NOT_FOUND", missingClient.code());
        assertEquals(0, profileCount(unknownClientName.key()));

        String referenceTable = "it_ref_" + UUID.randomUUID().toString().replace("-", "");
        createProfileReferenceTable(referenceTable);
        try {
            long firstSchema = schemaId(sharedNameFirst.id());
            long secondSchema = schemaId(sharedNameSecond.id());
            insertProfileReference(referenceTable, sharedNameFirst.id(), firstSchema);
            assertEquals("23503", sqlState(() -> insertProfileReference(referenceTable, sharedNameFirst.id(), secondSchema)));
            assertEquals("23001", sqlState(() -> deleteProfile(sharedNameFirst.id())));
        } finally {
            dropTable(referenceTable);
        }
    }

    /** PostgreSQL belegt Profil-Unique/Race, den zusammengesetzten Fremdschlüssel und Mandantenfilter der neuen SQL. */
    @Test
    void qualityElementTypesEnforceProfileUniquenessAndClientScopedReads() throws Exception {
        long firstClient = createClient("quality-type-first");
        long secondClient = createClient("quality-type-second");
        var firstProfile = repository.create(firstClient, CheckProfileName.from("Profile One"), "profile_actor");
        var anotherProfile = repository.create(firstClient, CheckProfileName.from("Profile Two"), "profile_actor");
        var foreignProfile = repository.create(secondClient, CheckProfileName.from("Foreign Profile"), "profile_actor");

        var created = qualityElementTypes.create(firstClient, firstProfile.id(), QualityElementTypeName.from("Krümelfrei"), "type_actor");
        assertEquals(0, created.version());
        assertEquals(firstProfile.id(), created.profileId());
        var caseChanged = qualityElementTypes.rename(firstClient, firstProfile.id(), created.id(),
                QualityElementTypeName.from("krümelfrei"), "rename_actor", created.version());
        assertEquals("krümelfrei", caseChanged.name().value());
        assertEquals(1, caseChanged.version());
        assertThrows(QualityElementTypeAlreadyExistsException.class,
                () -> qualityElementTypes.create(firstClient, firstProfile.id(), QualityElementTypeName.from("KRÜMELFREI"), "type_actor"));
        assertEquals("krümelfrei", qualityElementTypes.create(firstClient, anotherProfile.id(),
                QualityElementTypeName.from("krümelfrei"), "type_actor").name().value());

        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger createdByRace = new AtomicInteger();
        AtomicInteger conflicts = new AtomicInteger();
        AtomicInteger unexpected = new AtomicInteger();
        try (var executor = Executors.newFixedThreadPool(2)) {
            var one = executor.submit(() -> tryCreateQualityType(firstClient, firstProfile.id(), "Race Type", start,
                    createdByRace, conflicts, unexpected));
            var two = executor.submit(() -> tryCreateQualityType(firstClient, firstProfile.id(), "Race Type", start,
                    createdByRace, conflicts, unexpected));
            start.countDown();
            one.get();
            two.get();
        }
        assertEquals(1, createdByRace.get());
        assertEquals(1, conflicts.get());
        assertEquals(0, unexpected.get());

        var raceTarget = qualityElementTypes.create(firstClient, firstProfile.id(), QualityElementTypeName.from("Rename Source"), "type_actor");
        var raceVersion = raceTarget.version();
        CountDownLatch renameStart = new CountDownLatch(1);
        AtomicInteger renamed = new AtomicInteger();
        AtomicInteger stale = new AtomicInteger();
        AtomicInteger renameUnexpected = new AtomicInteger();
        try (var executor = Executors.newFixedThreadPool(2)) {
            var one = executor.submit(() -> tryRenameQualityType(firstClient, firstProfile.id(), raceTarget.id(), "Rename One", raceVersion,
                    renameStart, renamed, stale, renameUnexpected));
            var two = executor.submit(() -> tryRenameQualityType(firstClient, firstProfile.id(), raceTarget.id(), "Rename Two", raceVersion,
                    renameStart, renamed, stale, renameUnexpected));
            renameStart.countDown();
            one.get(); two.get();
        }
        assertEquals(1, renamed.get(), "genau eine Typ-Umbenennung mit gleicher Version gewinnt");
        assertEquals(1, stale.get(), "zweite Typ-Umbenennung wird als Versionskonflikt abgebildet");
        assertEquals(0, renameUnexpected.get(), "Versionsrennen darf keinen unerwarteten Fehler/500 erzeugen");

        var beforeForeignUpdate = qualityElementTypes.findByNameKey(firstClient, firstProfile.id(),
                QualityElementTypeName.from("Rename One").key()).orElseGet(() -> qualityElementTypes.findByNameKey(firstClient,
                        firstProfile.id(), QualityElementTypeName.from("Rename Two").key()).orElseThrow());
        String oldForeignName = beforeForeignUpdate.name().value();
        NotFoundException foreignUpdate = assertThrows(NotFoundException.class,
                () -> renameQualityTypeForClient(secondClient, firstProfile.id(), beforeForeignUpdate, "Unauthorized Rename"));
        assertEquals("QUALITY_ELEMENT_TYPE_NOT_FOUND", foreignUpdate.code());
        assertEquals(oldForeignName, qualityElementTypes.findByNameKey(firstClient, firstProfile.id(),
                beforeForeignUpdate.name().key()).orElseThrow().name().value());

        long firstSchema = schemaId(firstProfile.id());
        long foreignSchema = schemaId(foreignProfile.id());
        assertEquals("23505", sqlState(() -> insertQualityElementType(firstProfile.id(), firstSchema,
                "Duplicate", created.name().key(), "type_actor")));
        assertEquals("23503", sqlState(() -> insertQualityElementType(firstProfile.id(), foreignSchema,
                "Wrong Schema", "wrong schema", "type_actor")));
        assertTypeStamps(firstClient, created.id(), "type_actor", "rename_actor", 1);
        assertTrue(qualityElementTypes.findAllByProfile(secondClient, firstProfile.id()).isEmpty(),
                "fremder Mandant darf den Qualitätsmerkmaltyp trotz aktueller Profil-ID nicht lesen");
        assertTrue(qualityElementTypes.findByNameKey(secondClient, firstProfile.id(), created.name().key()).isEmpty(),
                "fremder Mandant darf den Namen nicht auflösen");
        assertTrue(qualityElementTypes.findAllByProfile(firstClient, foreignProfile.id()).isEmpty());
        assertTrue(firstSchema != foreignSchema, "Testdaten müssen verschiedene Schemas haben");
        NotFoundException foreignProfileCreate = assertThrows(NotFoundException.class, () ->
                qualityElementTypes.create(secondClient, firstProfile.id(), QualityElementTypeName.from("No Access"), "type_actor"));
        assertEquals("PROFILE_NOT_FOUND", foreignProfileCreate.code());
    }

    private static void tryCreateQualityType(long clientId, long profileId, String name, CountDownLatch start,
            AtomicInteger created, AtomicInteger conflicts, AtomicInteger unexpected) {
        try {
            start.await();
            qualityElementTypes.create(clientId, profileId, QualityElementTypeName.from(name), "race_actor");
            created.incrementAndGet();
        } catch (QualityElementTypeAlreadyExistsException duplicate) {
            conflicts.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            unexpected.incrementAndGet();
        } catch (RuntimeException failure) {
            unexpected.incrementAndGet();
        }
    }

    private static void tryRenameQualityType(long clientId, long profileId, long typeId, String name, long version,
            CountDownLatch start, AtomicInteger renamed, AtomicInteger stale, AtomicInteger unexpected) {
        try {
            start.await();
            qualityElementTypes.rename(clientId, profileId, typeId, QualityElementTypeName.from(name), "race_actor", version);
            renamed.incrementAndGet();
        } catch (VersionConflictException conflict) {
            stale.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            unexpected.incrementAndGet();
        } catch (RuntimeException failure) {
            unexpected.incrementAndGet();
        }
    }

    private static void renameQualityTypeForClient(long clientId, long profileId, de.oopexpert.checkit.domain.QualityElementType type,
            String name) {
        qualityElementTypes.rename(clientId, profileId, type.id(), QualityElementTypeName.from(name), "other_actor", type.version());
    }

    private static void insertQualityElementType(long profileId, long schemaId, String name, String key, String actor)
            throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("INSERT INTO quality_element_type "
                        + "(check_schema_id, check_profile_id, name, name_key, created_by, updated_by) VALUES (?, ?, ?, ?, ?, ?)")) {
            statement.setLong(1, schemaId);
            statement.setLong(2, profileId);
            statement.setString(3, name);
            statement.setString(4, key);
            statement.setString(5, actor);
            statement.setString(6, actor);
            statement.executeUpdate();
        }
    }

    private static void assertTypeStamps(long clientId, long typeId, String createdBy, String updatedBy, long version) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT s.client_id, q.created_at, q.updated_at, q.created_by, "
                        + "q.updated_by, q.version FROM quality_element_type q "
                        + "JOIN check_schema s ON s.id=q.check_schema_id WHERE q.id=?")) {
            statement.setLong(1, typeId);
            try (var row = statement.executeQuery()) {
                assertTrue(row.next());
                assertEquals(clientId, row.getLong("client_id"));
                assertNotNull(row.getTimestamp("created_at"));
                assertNotNull(row.getTimestamp("updated_at"));
                assertEquals(createdBy, row.getString("created_by"));
                assertEquals(updatedBy, row.getString("updated_by"));
                assertEquals(version, row.getLong("version"));
            }
        }
    }

    private static void tryCreate(long clientId, String name, CountDownLatch start, AtomicInteger created,
            AtomicInteger conflicts, AtomicInteger unexpected) {
        try {
            start.await();
            repository.create(clientId, CheckProfileName.from(name), "race_actor");
            created.incrementAndGet();
        } catch (CheckProfileAlreadyExistsException duplicate) {
            conflicts.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            unexpected.incrementAndGet();
        } catch (RuntimeException failure) {
            unexpected.incrementAndGet();
        }
    }

    private static void tryRename(long clientId, long profileId, String name, long version, CountDownLatch start,
            AtomicInteger renamed, AtomicInteger stale, AtomicInteger unexpected) {
        try {
            start.await();
            repository.rename(clientId, profileId, CheckProfileName.from(name), "race_actor", version);
            renamed.incrementAndGet();
        } catch (VersionConflictException conflict) {
            stale.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            unexpected.incrementAndGet();
        } catch (RuntimeException failure) {
            unexpected.incrementAndGet();
        }
    }

    private static void assertStampsAndSchema(long clientId, long profileId, String actor) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT p.check_schema_id, s.client_id, p.created_at, p.updated_at, "
                        + "p.created_by, p.updated_by, p.version FROM check_profile p "
                        + "JOIN check_schema s ON s.id=p.check_schema_id WHERE p.id=?")) {
            statement.setLong(1, profileId);
            try (var row = statement.executeQuery()) {
                assertTrue(row.next());
                assertEquals(clientId, row.getLong("client_id"));
                assertNotNull(row.getTimestamp("created_at"));
                assertNotNull(row.getTimestamp("updated_at"));
                assertEquals(actor, row.getString("created_by"));
                assertEquals(actor, row.getString("updated_by"));
                assertEquals(0, row.getLong("version"));
            }
        }
    }

    private static void createProfileReferenceTable(String table) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
            var statement = connection.createStatement()) {
            statement.execute("CREATE TABLE " + table + " (profile_id bigint NOT NULL, check_schema_id bigint NOT NULL, "
                    + "FOREIGN KEY (profile_id, check_schema_id) REFERENCES check_profile (id, check_schema_id) ON DELETE RESTRICT)");
        }
    }

    private static void insertProfileReference(String table, long profileId, long schemaId) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("INSERT INTO " + table + " (profile_id, check_schema_id) VALUES (?, ?)")) {
            statement.setLong(1, profileId);
            statement.setLong(2, schemaId);
            statement.executeUpdate();
        }
    }

    private static void deleteProfile(long profileId) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("DELETE FROM check_profile WHERE id = ?")) {
            statement.setLong(1, profileId);
            statement.executeUpdate();
        }
    }

    private static long schemaId(long profileId) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT check_schema_id FROM check_profile WHERE id = ?")) {
            statement.setLong(1, profileId);
            try (var row = statement.executeQuery()) {
                assertTrue(row.next());
                return row.getLong(1);
            }
        }
    }

    private static int profileCount(String nameKey) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT count(*) FROM check_profile WHERE name_key = ?")) {
            statement.setString(1, nameKey);
            try (var row = statement.executeQuery()) {
                assertTrue(row.next());
                return row.getInt(1);
            }
        }
    }

    private static String sqlState(SqlAction action) {
        return assertThrows(SQLException.class, action::run).getSQLState();
    }

    private static void dropTable(String table) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.createStatement()) {
            statement.execute("DROP TABLE IF EXISTS " + table);
        }
    }

    private static long createClient(String name) {
        return new JdbcClientRepository(source()).create(name, ClientName.lookupKey(name), "profile_test_actor").id();
    }

    private static DataSourcePort source() {
        return new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return pool; } };
    }

    @FunctionalInterface
    private interface SqlAction { void run() throws SQLException; }
}
