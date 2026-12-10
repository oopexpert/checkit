package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.QualityElementTypeRepositoryPort;
import de.oopexpert.checkit.QualityElementRepositoryPort;
import de.oopexpert.checkit.domain.CategoryName;
import de.oopexpert.checkit.domain.CheckElementTypeName;
import de.oopexpert.checkit.domain.Importance;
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
import java.util.concurrent.TimeUnit;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** PostgreSQL belegt Profil-Unique-Race sowie transaktionale Versionskaskaden, Mandantenfilter und Sperren im Löschrennen. */
@Tag("integration")
class CheckProfileRepositoryIT {
    private static TestDatabase database;
    private static com.zaxxer.hikari.HikariDataSource pool;
    private static CheckProfileRepositoryPort repository;
    private static QualityElementTypeRepositoryPort qualityElementTypes;
    private static QualityElementRepositoryPort qualityElements;
    private static JdbcProfileReleaseRepository releases;

    @BeforeAll
    static void startDatabase() {
        database = SharedPostgres.newDatabase();
        var config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(8);
        config.addDataSourceProperty("ApplicationName", "checkit-profile-delete-it");
        pool = new com.zaxxer.hikari.HikariDataSource(config);
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").load().migrate();
        repository = new JdbcCheckProfileRepository(source());
        qualityElementTypes = new JdbcQualityElementTypeRepository(source());
        qualityElements = new JdbcQualityElementRepository(source());
        releases = new JdbcProfileReleaseRepository(source());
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

    @Test
    void profileDeletionIsAtomicAndClientScoped() throws Exception {
        ProfileFixture fixture = profileFixture("profile-delete-atomic", true);
        String referenceTable = "it_profile_ref_" + UUID.randomUUID().toString().replace("-", "");
        createTypeReferenceTable(referenceTable);
        try {
            insertTypeReference(referenceTable, fixture.typeId());
            IllegalStateException failure = assertThrows(IllegalStateException.class,
                    () -> repository.deleteWithQualityData(fixture.clientId(), fixture.profileId()));
            assertEquals("23001", ((SQLException) failure.getCause()).getSQLState());
            assertTrue(profileExists(fixture.profileId()), "Profil bleibt nach Fehler der späteren Typ-Löschung erhalten");
            assertEquals(1, countQualityTypes(fixture.profileId()), "Typen bleiben nach dem Fehlschlag erhalten");
            assertEquals(1, countQualityElements(fixture.profileId()), "Qualitätsmerkmale bleiben nach dem Fehlschlag erhalten");
        } finally {
            dropTable(referenceTable);
        }

        assertThrows(NotFoundException.class, () -> lockProfileIndividually(fixture.foreignClientId(), fixture.profileId()));
        assertEquals(0, deleteElementsIndividually(fixture.foreignClientId(), fixture.profileId()));
        assertEquals(0, deleteTypesIndividually(fixture.foreignClientId(), fixture.profileId()));
        assertThrows(NotFoundException.class, () -> deleteProfileIndividually(fixture.foreignClientId(), fixture.profileId()));
        assertEquals(1, countQualityTypes(fixture.profileId()), "fremder Mandant kann Typ nicht löschen");
        assertEquals(1, countQualityElements(fixture.profileId()), "fremder Mandant kann Qualitätsmerkmal nicht löschen");

        var clients = new JdbcClientRepository(source());
        assertEquals(2, clients.countContent(fixture.clientId()).profiles());
        repository.deleteWithQualityData(fixture.clientId(), fixture.profileId());
        assertEquals(1, clients.countContent(fixture.clientId()).profiles());
        assertEquals(0, countQualityTypes(fixture.profileId()));
        assertEquals(0, countQualityElements(fixture.profileId()));
        assertTrue(profileExists(fixture.otherProfileId()), "anderes Profil bleibt erhalten");
        assertEquals(1, countQualityTypes(fixture.otherProfileId()));
        assertEquals(1, countQualityElements(fixture.otherProfileId()));
        assertEquals(1, countCategories(fixture.clientId()), "Schema-Kategorien bleiben erhalten");
        assertEquals(1, countAssignments(fixture.clientId()), "Zuordnungen bleiben erhalten");
        assertEquals(1, countCheckElementTypes(fixture.clientId()), "Prüfmerkmaltypen bleiben erhalten");
        assertEquals(1, countUnits(fixture.clientId()), "Prüfobjekte bleiben erhalten");
    }

    @Test
    void profileDeletionWaitsForConcurrentQualityElementInsert() throws Exception {
        ProfileFixture fixture = profileFixture("profile-delete-race", false);
        CountDownLatch inserted = new CountDownLatch(1);
        CountDownLatch commitInsert = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var insert = executor.submit(() -> insertQualityElementAndHold(fixture, inserted, commitInsert));
            assertTrue(inserted.await(5, TimeUnit.SECONDS), "Insert hat seine FK-geschützte Zeile noch nicht angelegt");

            var deletionStarted = new CountDownLatch(1);
            var delete = executor.submit(() -> {
                deletionStarted.countDown();
                repository.deleteWithQualityData(fixture.clientId(), fixture.profileId());
            });
            assertTrue(deletionStarted.await(5, TimeUnit.SECONDS));
            awaitDeleteLockWait();
            assertTrue(!delete.isDone(), "Löschung muss bis zum Ende der Insert-Transaktion warten");
            commitInsert.countDown();
            insert.get(5, TimeUnit.SECONDS);
            delete.get(5, TimeUnit.SECONDS);
        } finally {
            commitInsert.countDown();
        }
        assertEquals(0, countQualityTypes(fixture.profileId()));
        assertEquals(0, countQualityElements(fixture.profileId()));
        assertTrue(!profileExists(fixture.profileId()), "nach dem Wettlauf darf kein Teilzustand zurückbleiben");

        var profile = repository.create(fixture.clientId(), CheckProfileName.from("Concurrent Type Profile"), "profile_actor");
        CountDownLatch deletionReady = new CountDownLatch(1);
        CountDownLatch createStarted = new CountDownLatch(1);
        try (var executor = Executors.newSingleThreadExecutor(); var connection = pool.getConnection()) {
            connection.setAutoCommit(false);
            JdbcCheckProfileRepository.lockProfile(connection, fixture.clientId(), profile.id());
            JdbcCheckProfileRepository.deleteQualityElements(connection, fixture.clientId(), profile.id());
            JdbcCheckProfileRepository.deleteQualityElementTypes(connection, fixture.clientId(), profile.id());
            JdbcCheckProfileRepository.deleteProfile(connection, fixture.clientId(), profile.id());
            deletionReady.countDown();

            var create = executor.submit(() -> {
                createStarted.countDown();
                try {
                    qualityElementTypes.create(fixture.clientId(), profile.id(),
                            QualityElementTypeName.from("Concurrent Type"), "race_actor");
                    return null;
                } catch (NotFoundException failure) {
                    return failure;
                }
            });
            assertTrue(deletionReady.await(5, TimeUnit.SECONDS));
            assertTrue(createStarted.await(5, TimeUnit.SECONDS));
            awaitQualityTypeInsertLockWait();
            assertTrue(!create.isDone(), "Typ-Insert muss bis zum Commit der Profil-Löschung auf den Fremdschlüssel warten");
            connection.commit();
            NotFoundException failure = create.get(5, TimeUnit.SECONDS);
            assertNotNull(failure);
            assertEquals("PROFILE_NOT_FOUND", failure.code());
        }
        assertEquals(0, countQualityTypes(profile.id()), "nach der Profil-Löschung darf kein verwaister Typ existieren");
    }

    @Test
    void profileDeletionRemovesVersionsAndUnusedSchemaReleases() throws Exception {
        ProfileFixture fixture = profileFixture("profile-delete-releases", true);
        var foreignProfile = repository.create(fixture.foreignClientId(), CheckProfileName.from("Foreign"), "actor");
        releases.freeze(fixture.clientId(), fixture.profileId(), "actor");
        releases.freeze(fixture.clientId(), fixture.otherProfileId(), "actor");
        releases.freeze(fixture.foreignClientId(), foreignProfile.id(), "actor");
        long ownSchemaRelease = schemaReleaseId(fixture.profileId());
        long foreignSchemaRelease = schemaReleaseId(foreignProfile.id());
        assertEquals(0, deleteReleaseQualityElements(fixture.foreignClientId(), fixture.profileId()));
        assertEquals(1, count("release_quality_element", "profile_release_id", profileReleaseId(fixture.profileId())),
                "fremder Mandant: Versionen unverändert");
        assertEquals(0, deleteReleaseQualityElementTypes(fixture.foreignClientId(), fixture.profileId()));
        assertEquals(0, deleteProfileReleases(fixture.foreignClientId(), fixture.profileId()));
        assertEquals(0, deleteUnusedSchemaCopy("release_check_element", fixture.foreignClientId()));
        assertEquals(0, deleteUnusedSchemaCopy("release_unit_under_test", fixture.foreignClientId()));
        assertEquals(0, deleteUnusedSchemaCopy("release_categorized_check_element_type", fixture.foreignClientId()));
        assertEquals(0, deleteUnusedSchemaCopy("release_category", fixture.foreignClientId()));
        assertEquals(0, deleteUnusedSchemaCopy("release_check_element_type", fixture.foreignClientId()));
        assertEquals(0, deleteUnusedSchemaReleases(fixture.foreignClientId()));
        int deletedChecks = assertDoesNotThrow(() -> deleteUnusedSchemaCopy("release_check_element", fixture.clientId()),
                "Versionen des anderen Prüfprofils bleiben vollständig lesbar");
        assertEquals(1, count("release_check_element", "schema_release_id", ownSchemaRelease),
                "Versionen des anderen Prüfprofils bleiben vollständig lesbar");
        assertEquals(0, deletedChecks, "Versionen des anderen Prüfprofils bleiben vollständig lesbar");
        assertTrue(profileReleaseExists(fixture.profileId()));
        assertTrue(profileReleaseExists(foreignProfile.id()), "fremder Mandant: Versionen unverändert");
        assertEquals(1, releaseCopyCount("release_category", ownSchemaRelease),
                "Schema-Stand, den das andere Profil verwendet, bleibt vollständig lesbar");

        try (var connection = pool.getConnection()) {
            connection.setAutoCommit(false);
            try {
                JdbcProfileReleaseRepository.deleteQualityElements(connection, fixture.clientId(), fixture.profileId());
                JdbcProfileReleaseRepository.deleteQualityElementTypes(connection, fixture.clientId(), fixture.profileId());
                JdbcProfileReleaseRepository.deleteProfileReleases(connection, fixture.clientId(), fixture.profileId());
                JdbcProfileReleaseRepository.deleteUnusedCheckElements(connection, fixture.clientId());
                JdbcProfileReleaseRepository.deleteUnusedUnits(connection, fixture.clientId());
                JdbcProfileReleaseRepository.deleteUnusedAssignments(connection, fixture.clientId());
                JdbcProfileReleaseRepository.deleteUnusedCategories(connection, fixture.clientId());
                JdbcProfileReleaseRepository.deleteUnusedCheckElementTypes(connection, fixture.clientId());
                JdbcProfileReleaseRepository.deleteUnusedSchemaReleases(connection, fixture.clientId());
                assertTrue(profileReleaseExists(fixture.otherProfileId()));
                assertEquals(1, releaseCopyCount("release_unit_under_test", ownSchemaRelease),
                        "Versionen des anderen Prüfprofils bleiben vollständig lesbar");
                assertEquals(1, releaseCopyCount("release_category", ownSchemaRelease),
                        "Versionen des anderen Prüfprofils bleiben vollständig lesbar");
            } finally {
                connection.rollback();
            }
        }

        long foreignOrphanSchemaRelease = createUnreferencedSchemaRelease(fixture.foreignClientId());
        createReleaseCategory(foreignOrphanSchemaRelease);
        assertEquals(0, deleteUnusedCategories(fixture.clientId()), "Löschung betrifft keinen fremden Mandanten");
        assertTrue(schemaReleaseExists(foreignOrphanSchemaRelease), "fremder Schema-Stand bleibt erhalten");
        assertEquals(1, releaseCopyCount("release_category", foreignOrphanSchemaRelease));
        assertEquals(1, deleteUnusedCategories(fixture.foreignClientId()));
        deleteUnusedCheckElementTypes(fixture.foreignClientId());
        deleteUnusedSchemaReleases(fixture.foreignClientId());
        long ownOrphanSchemaRelease = createUnreferencedSchemaRelease(fixture.clientId());
        assertEquals(0, deleteUnusedSchemaReleases(fixture.foreignClientId()));
        assertTrue(schemaReleaseExists(ownOrphanSchemaRelease), "Mandantenfilter der Schema-Stand-Löschung");

        String referenceTable = "it_release_ref_" + UUID.randomUUID().toString().replace("-", "");
        createSchemaReleaseReferenceTable(referenceTable);
        long orphanSchemaRelease = createUnreferencedSchemaRelease(fixture.clientId());
        insertSchemaReleaseReference(referenceTable, orphanSchemaRelease);
        try {
            IllegalStateException failure = assertThrows(IllegalStateException.class,
                    () -> repository.deleteWithQualityData(fixture.clientId(), fixture.profileId()));
            assertEquals("23001", ((SQLException) failure.getCause()).getSQLState());
            assertTrue(profileExists(fixture.profileId()));
            assertTrue(profileReleaseExists(fixture.profileId()), "Versionen nach Rollback unverändert");
            assertTrue(schemaReleaseExists(ownSchemaRelease), "Schema-Stand nach Rollback unverändert");
        } finally {
            dropTable(referenceTable);
        }

        repository.deleteWithQualityData(fixture.clientId(), fixture.profileId());
        assertFalse(profileReleaseExists(fixture.profileId()));
        assertTrue(schemaReleaseExists(ownSchemaRelease), "Versionen des anderen Prüfprofils bleiben vollständig lesbar");
        assertTrue(profileReleaseExists(foreignProfile.id()), "fremder Mandant: Versionen unverändert");

        assertTrue(schemaReleaseExists(ownSchemaRelease), "zweites Profil verwendet denselben Schema-Stand");
        assertEquals(1, releaseCopyCount("release_category", ownSchemaRelease),
                "Versionen des anderen Prüfprofils bleiben vollständig lesbar");
        repository.deleteWithQualityData(fixture.clientId(), fixture.otherProfileId());
        assertFalse(schemaReleaseExists(ownSchemaRelease));
        assertTrue(schemaReleaseExists(foreignSchemaRelease), "Schema-Stand eines anderen Mandanten bleibt erhalten");
        assertEquals(0, releaseCopyCount("release_category", ownSchemaRelease));
        assertTrue(profileExists(foreignProfile.id()));
    }

    @Test
    void profileDeletionWaitsForConcurrentRelease() throws Exception {
        ProfileFixture fixture = profileFixture("profile-delete-release-race", false);
        releases.freeze(fixture.clientId(), fixture.profileId(), "actor");
        long schemaRelease = schemaReleaseId(fixture.profileId());
        deleteReleaseQualityElements(fixture.clientId(), fixture.profileId());
        deleteReleaseQualityElementTypes(fixture.clientId(), fixture.profileId());
        deleteProfileReleases(fixture.clientId(), fixture.profileId());
        CountDownLatch releaseWritten = new CountDownLatch(1);
        CountDownLatch commitRelease = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var release = executor.submit(() -> holdReleaseTransaction(fixture, schemaRelease, releaseWritten, commitRelease));
            assertTrue(releaseWritten.await(5, TimeUnit.SECONDS));
            CountDownLatch deleteStarted = new CountDownLatch(1);
            var delete = executor.submit(() -> {
                deleteStarted.countDown();
                repository.deleteWithQualityData(fixture.clientId(), fixture.profileId());
            });
            assertTrue(deleteStarted.await(5, TimeUnit.SECONDS));
            awaitProfileReleaseDeleteLockWait();
            assertFalse(delete.isDone(), "Löschen wartet auf die transaktionale Freigabe");
            commitRelease.countDown();
            release.get(5, TimeUnit.SECONDS);
            delete.get(5, TimeUnit.SECONDS);
        } finally {
            commitRelease.countDown();
        }
        assertFalse(profileExists(fixture.profileId()));
        assertFalse(profileReleaseExists(fixture.profileId()), "keine Version darf ohne Prüfprofil zurückbleiben");
    }

    private static ProfileFixture profileFixture(String prefix, boolean withQualityElement) {
        String unique = prefix + "-" + UUID.randomUUID();
        long client = createClient(unique);
        long foreignClient = createClient(unique + "-foreign");
        var profile = repository.create(client, CheckProfileName.from("Delete Profile"), "profile_actor");
        var otherProfile = repository.create(client, CheckProfileName.from("Other Profile"), "profile_actor");
        var category = new JdbcCategoryRepository(source()).create(client, CategoryName.from("Sanitär"), "profile_actor");
        var checkType = new JdbcCheckElementTypeRepository(source()).create(client, CheckElementTypeName.from("Sauberkeit"), "m²", "profile_actor");
        var assignment = new JdbcCategoryTypeRepository(source()).create(client, category.id(), checkType,
                Importance.rehydrate(3), "profile_actor");
        var unit = new JdbcUnitUnderTestRepository(source()).create(client, category.id(),
                de.oopexpert.checkit.domain.UnitUnderTestName.from("WC"), "profile_actor");
        new JdbcCheckElementRepository(source()).create(client, unit.id(), assignment,
                de.oopexpert.checkit.domain.MaxValue.rehydrate(null), "profile_actor");
        var type = qualityElementTypes.create(client, profile.id(), QualityElementTypeName.from("Sichtbar sauber"), "profile_actor");
        if (withQualityElement) {
            qualityElements.create(client, profile.id(), QualityElementTypeName.from("Sichtbar sauber"),
                    "Sanitär", "Sauberkeit", "profile_actor");
        }
        qualityElementTypes.create(client, otherProfile.id(), QualityElementTypeName.from("Other Type"), "profile_actor");
        qualityElements.create(client, otherProfile.id(), QualityElementTypeName.from("Other Type"),
                "Sanitär", "Sauberkeit", "profile_actor");
        return new ProfileFixture(client, foreignClient, profile.id(), otherProfile.id(), type.id(), assignment.id());
    }

    private static int deleteElementsIndividually(long clientId, long profileId) throws SQLException {
        try (var connection = pool.getConnection()) {
            return JdbcCheckProfileRepository.deleteQualityElements(connection, clientId, profileId);
        }
    }

    private static int deleteReleaseQualityElements(long clientId, long profileId) throws SQLException {
        try (var connection = pool.getConnection()) {
            return JdbcProfileReleaseRepository.deleteQualityElements(connection, clientId, profileId);
        }
    }

    private static int deleteReleaseQualityElementTypes(long clientId, long profileId) throws SQLException {
        try (var connection = pool.getConnection()) {
            return JdbcProfileReleaseRepository.deleteQualityElementTypes(connection, clientId, profileId);
        }
    }

    private static int deleteProfileReleases(long clientId, long profileId) throws SQLException {
        try (var connection = pool.getConnection()) {
            return JdbcProfileReleaseRepository.deleteProfileReleases(connection, clientId, profileId);
        }
    }

    private static int deleteUnusedSchemaCopy(String table, long clientId) throws SQLException {
        try (var connection = pool.getConnection()) {
            return switch (table) {
                case "release_check_element" -> JdbcProfileReleaseRepository.deleteUnusedCheckElements(connection, clientId);
                case "release_unit_under_test" -> JdbcProfileReleaseRepository.deleteUnusedUnits(connection, clientId);
                case "release_categorized_check_element_type" -> JdbcProfileReleaseRepository.deleteUnusedAssignments(connection, clientId);
                case "release_category" -> JdbcProfileReleaseRepository.deleteUnusedCategories(connection, clientId);
                case "release_check_element_type" -> JdbcProfileReleaseRepository.deleteUnusedCheckElementTypes(connection, clientId);
                default -> throw new IllegalArgumentException("Unexpected schema copy table");
            };
        }
    }

    private static int deleteUnusedSchemaReleases(long clientId) throws SQLException {
        try (var connection = pool.getConnection()) {
            return JdbcProfileReleaseRepository.deleteUnusedSchemaReleases(connection, clientId);
        }
    }

    private static int deleteUnusedCheckElementTypes(long clientId) throws SQLException {
        try (var connection = pool.getConnection()) {
            return JdbcProfileReleaseRepository.deleteUnusedCheckElementTypes(connection, clientId);
        }
    }

    private static long schemaReleaseId(long profileId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "SELECT schema_release_id FROM profile_release WHERE origin_profile_id=? ORDER BY release_number LIMIT 1")) {
            statement.setLong(1, profileId);
            try (var row = statement.executeQuery()) {
                assertTrue(row.next());
                return row.getLong(1);
            }
        }
    }

    private static boolean schemaReleaseExists(long id) throws SQLException {
        return count("schema_release", "id", id) > 0;
    }

    private static boolean profileReleaseExists(long profileId) throws SQLException {
        return count("profile_release", "origin_profile_id", profileId) > 0;
    }

    private static long profileReleaseId(long profileId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "SELECT id FROM profile_release WHERE origin_profile_id=? ORDER BY release_number LIMIT 1")) {
            statement.setLong(1, profileId);
            try (var row = statement.executeQuery()) { assertTrue(row.next()); return row.getLong(1); }
        }
    }

    private static int releaseCopyCount(String table, long schemaReleaseId) throws SQLException {
        return count(table, "schema_release_id", schemaReleaseId);
    }

    private static void createSchemaReleaseReferenceTable(String table) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.createStatement()) {
            statement.execute("CREATE TABLE " + table + " (release_id bigint NOT NULL REFERENCES schema_release(id) ON DELETE RESTRICT)");
        }
    }

    private static void insertSchemaReleaseReference(String table, long id) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO " + table + " (release_id) VALUES (?)")) {
            statement.setLong(1, id);
            statement.executeUpdate();
        }
    }

    private static long createUnreferencedSchemaRelease(long clientId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO schema_release(check_schema_id,content_digest,created_by) "
                        + "SELECT id,?,? FROM check_schema WHERE client_id=? RETURNING id")) {
            statement.setString(1, UUID.randomUUID().toString().replace("-", "").repeat(2));
            statement.setString(2, "actor");
            statement.setLong(3, clientId);
            try (var row = statement.executeQuery()) { assertTrue(row.next()); return row.getLong(1); }
        }
    }

    private static void createReleaseCategory(long schemaReleaseId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO release_category(schema_release_id,origin_id,name) VALUES(?,?,?)")) {
            statement.setLong(1, schemaReleaseId);
            statement.setLong(2, 1);
            statement.setString(3, "Foreign Category");
            statement.executeUpdate();
        }
    }

    private static void deleteReleaseById(long releaseId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "DELETE FROM profile_release WHERE id=?")) {
            statement.setLong(1, releaseId);
            statement.executeUpdate();
        }
    }

    private static int deleteUnusedCategories(long clientId) throws SQLException {
        try (var connection = pool.getConnection()) {
            return JdbcProfileReleaseRepository.deleteUnusedCategories(connection, clientId);
        }
    }

    private static void holdReleaseTransaction(ProfileFixture fixture, long schemaId, CountDownLatch written,
            CountDownLatch commit) {
        try (var connection = pool.getConnection()) {
            connection.setAutoCommit(false);
                JdbcCheckProfileRepository.lockProfile(connection, fixture.clientId(), fixture.profileId());
            var profile = repository.findAllByClient(fixture.clientId()).stream()
                    .filter(item -> item.id() == fixture.profileId()).findFirst().orElseThrow();
            try (var statement = connection.prepareStatement("INSERT INTO profile_release "
                    + "(check_schema_id,schema_release_id,origin_profile_id,release_number,name,content_digest,released_by) "
                    + "VALUES(?, ?, ?, 1, ?, ?, ?)")) {
                statement.setLong(1, schemaId(fixture.profileId()));
                statement.setLong(2, schemaId);
                statement.setLong(3, fixture.profileId());
                statement.setString(4, profile.name().value());
                statement.setString(5, "0".repeat(64));
                statement.setString(6, "race_actor");
                statement.executeUpdate();
            }
            written.countDown();
            if (!commit.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("Freigabe-Transaktion nicht freigegeben");
            connection.commit();
        } catch (Exception failure) {
            throw new IllegalStateException("Parallele Freigabe fehlgeschlagen", failure);
        } finally {
            commit.countDown();
        }
    }

    private static void awaitProfileReleaseDeleteLockWait() throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (System.nanoTime() < deadline) {
            try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                    "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' "
                            + "AND query LIKE 'SELECT p.id FROM check_profile p JOIN check_schema s%'")) {
                try (var row = statement.executeQuery()) { row.next(); if (row.getInt(1) > 0) return; }
            }
            Thread.sleep(20);
        }
        throw new AssertionError("Löschvorgang wartete nicht auf Profil-Sperre der Freigabe");
    }

    private static void lockProfileIndividually(long clientId, long profileId) throws SQLException {
        try (var connection = pool.getConnection()) {
            JdbcCheckProfileRepository.lockProfile(connection, clientId, profileId);
        }
    }

    private static int deleteTypesIndividually(long clientId, long profileId) throws SQLException {
        try (var connection = pool.getConnection()) {
            return JdbcCheckProfileRepository.deleteQualityElementTypes(connection, clientId, profileId);
        }
    }

    private static void deleteProfileIndividually(long clientId, long profileId) throws SQLException {
        try (var connection = pool.getConnection()) {
            JdbcCheckProfileRepository.deleteProfile(connection, clientId, profileId);
        }
    }

    private static void insertQualityElementAndHold(ProfileFixture fixture, CountDownLatch inserted, CountDownLatch release) {
        try (var connection = pool.getConnection()) {
            connection.setAutoCommit(false);
            try (var statement = connection.prepareStatement("INSERT INTO quality_element(check_schema_id,check_profile_id,"
                    + "quality_element_type_id,categorized_check_element_type_id,created_by) VALUES(?,?,?,?,?)")) {
                statement.setLong(1, schemaId(fixture.profileId()));
                statement.setLong(2, fixture.profileId());
                statement.setLong(3, fixture.typeId());
                statement.setLong(4, fixture.assignmentId());
                statement.setString(5, "race_actor");
                statement.executeUpdate();
            }
            inserted.countDown();
            if (!release.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("Insert-Transaktion wurde nicht freigegeben");
            connection.commit();
        } catch (Exception failure) {
            throw new IllegalStateException("Paralleler Qualitätsmerkmal-Insert fehlgeschlagen", failure);
        } finally {
            release.countDown();
        }
    }

    private static void awaitDeleteLockWait() throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (System.nanoTime() < deadline) {
            try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                    "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' "
                            + "AND query LIKE 'SELECT p.id FROM check_profile p JOIN check_schema s%'")) {
                try (var row = statement.executeQuery()) {
                    row.next();
                    if (row.getInt(1) > 0) return;
                }
            }
            Thread.sleep(20);
        }
        throw new AssertionError("Löschtransaktion erreichte innerhalb des Zeitlimits keine Profil-Zeilensperre");
    }

    private static void awaitQualityTypeInsertLockWait() throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (System.nanoTime() < deadline) {
            try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                    "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' "
                            + "AND query LIKE 'INSERT INTO quality_element_type%'")) {
                try (var row = statement.executeQuery()) {
                    row.next();
                    if (row.getInt(1) > 0) return;
                }
            }
            Thread.sleep(20);
        }
        throw new AssertionError("Typ-Insert erreichte innerhalb des Zeitlimits keinen Profil-Fremdschlüssel-Lock");
    }

    private static void createTypeReferenceTable(String table) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.createStatement()) {
            statement.execute("CREATE TABLE " + table + " (type_id bigint NOT NULL REFERENCES quality_element_type(id) ON DELETE RESTRICT)");
        }
    }

    private static void insertTypeReference(String table, long typeId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement("INSERT INTO " + table + " (type_id) VALUES (?)")) {
            statement.setLong(1, typeId);
            statement.executeUpdate();
        }
    }

    private static int countQualityTypes(long profileId) throws SQLException { return count("quality_element_type", "check_profile_id", profileId); }
    private static int countQualityElements(long profileId) throws SQLException { return count("quality_element", "check_profile_id", profileId); }
    private static int count(String table, String column, long value) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "SELECT count(*) FROM " + table + " WHERE " + column + "=?")) {
            statement.setLong(1, value);
            try (var row = statement.executeQuery()) { row.next(); return row.getInt(1); }
        }
    }
    private static boolean profileExists(long id) throws SQLException { return count("check_profile", "id", id) > 0; }
    private static int countCategories(long clientId) throws SQLException { return countByClient("category", clientId); }
    private static int countCheckElementTypes(long clientId) throws SQLException { return countByClient("check_element_type", clientId); }
    private static int countAssignments(long clientId) throws SQLException { return countByClient("categorized_check_element_type", clientId); }
    private static int countUnits(long clientId) throws SQLException { return countByClient("unit_under_test", clientId); }
    private static int countByClient(String table, long clientId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "SELECT count(*) FROM " + table + " t JOIN check_schema s ON s.id=t.check_schema_id WHERE s.client_id=?")) {
            statement.setLong(1, clientId);
            try (var row = statement.executeQuery()) { row.next(); return row.getInt(1); }
        }
    }

    private record ProfileFixture(long clientId, long foreignClientId, long profileId, long otherProfileId,
            long typeId, long assignmentId) { }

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
