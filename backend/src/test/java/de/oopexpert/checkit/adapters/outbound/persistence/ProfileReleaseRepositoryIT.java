package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.release.ChangeToken;
import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.checkit.domain.check.RequiredRatings;
import de.oopexpert.checkit.domain.release.ContentDigest;
import de.oopexpert.checkit.domain.release.DraftChangedException;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.release.NothingToReleaseException;
import de.oopexpert.checkit.domain.release.ProfileContent;
import de.oopexpert.checkit.domain.release.ReleaseConflictException;
import de.oopexpert.checkit.domain.release.SchemaContent;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Types;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** PostgreSQL-Risiko: vollständige Kopie in einer schreibenden REPEATABLE-READ-Transaktion, Rollback und konkurrierende Sperren/Unique-Konflikte. */
@Tag("integration")
class ProfileReleaseRepositoryIT {
    private static TestDatabase database;
    private static com.zaxxer.hikari.HikariDataSource pool;
    private static JdbcProfileReleaseRepository repository;

    @BeforeAll
    static void startDatabase() {
        database = SharedPostgres.newDatabase();
        var config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(10);
        config.addDataSourceProperty("ApplicationName", "checkit-profile-release-it");
        pool = new com.zaxxer.hikari.HikariDataSource(config);
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").load().migrate();
        repository = new JdbcProfileReleaseRepository(source());
    }

    @AfterAll
    static void closeDatabase() { if (pool != null) pool.close(); }

    @Test
    void releaseCopiesDraftCompletelyAndStaysImmutable() throws Exception {
        Fixture fixture = fixture("release-complete");
        var released = repository.freeze(fixture.clientId(), fixture.profileId(), "release_actor");
        assertEquals(1, released.releaseNumber());
        assertEquals("release_actor", released.releasedBy());
        assertSchemaCopy(fixture);
        assertProfileCopy(fixture);

        long secondProfile = insertId("INSERT INTO check_profile(check_schema_id,name,name_key,created_by,updated_by) VALUES(?,'Second Profile','second-profile','it','it') RETURNING id", fixture.schemaId());
        repository.freeze(fixture.clientId(), secondProfile, "second_actor");
        assertEquals(1, count("schema_release", "check_schema_id", fixture.schemaId()), "derselbe Schema-Stand wird nicht dupliziert");

        // An external writer updates both an already-read category and the next table while freeze is waiting on that table.
        Fixture snapshotFixture = fixture("release-snapshot");
        String viewedSnapshotToken = repository.status(snapshotFixture.clientId(), snapshotFixture.profileId()).changeToken();
        try (var writer = pool.getConnection()) {
            writer.setAutoCommit(false);
            try (var lock = writer.createStatement()) { lock.execute("LOCK TABLE check_element_type IN ACCESS EXCLUSIVE MODE"); }
            try (var executor = Executors.newSingleThreadExecutor()) {
                var freeze = executor.submit(() -> repository.freeze(snapshotFixture.clientId(), snapshotFixture.profileId(),
                        "snapshot_actor", viewedSnapshotToken));
                awaitQueryWait("SELECT t.id,t.name,t.unit FROM check_element_type");
                try (var update = writer.prepareStatement("UPDATE category SET name='Category After' WHERE id=?")) {
                    update.setLong(1, snapshotFixture.categoryId()); update.executeUpdate();
                }
                try (var update = writer.prepareStatement("UPDATE check_element_type SET name='Type After' WHERE id=?")) {
                    update.setLong(1, snapshotFixture.checkTypeId()); update.executeUpdate();
                }
                writer.commit();
                freeze.get(8, TimeUnit.SECONDS);
            }
        }
        assertEquals("Category Before", releaseCategoryName(snapshotFixture.profileId()));
        assertEquals("Type Before", releaseCheckTypeName(snapshotFixture.profileId()));

        mutateDraft(fixture);
        assertSchemaCopy(fixture);
        assertProfileCopy(fixture);
        deleteDraftProfile(fixture.profileId());
        assertProfileCopy(fixture);
        Fixture rollback = fixture("release-rollback");
        installFailingQualityCopyTrigger();
        try {
            assertThrows(IllegalStateException.class, () -> repository.freeze(rollback.clientId(), rollback.profileId(), "rollback_actor"));
        } finally {
            dropFailingQualityCopyTrigger();
        }
        assertEquals(0, countByProfile("profile_release", "origin_profile_id", rollback.profileId()), "Fehler der späten Kopie rollt alle Tabellen zurück");
        assertEquals(0, count("schema_release", "check_schema_id", rollback.schemaId()), "auch der Schema-Stand wird zurückgerollt");

        Fixture ratingFixture = fixture("release-required-ratings");
        repository.freeze(ratingFixture.clientId(), ratingFixture.profileId(), "rating_actor");
        assertTrue(repository.hasRequiredRatings(ratingFixture.clientId(), ratingFixture.profileId()),
                "aktuelle Freigabe enthält notwendige Bewertungen");
        long foreignClient = createClient("release-rating-foreign");
        assertFalse(repository.hasRequiredRatings(foreignClient, ratingFixture.profileId()),
                "fremder Mandant erhält trotz gleicher Profil-ID keine Bewertungen");
        appendProfileRelease(ratingFixture);
        assertFalse(repository.hasRequiredRatings(ratingFixture.clientId(), ratingFixture.profileId()),
                "aktuelle Freigabe ohne Bewertungen zählt, ältere Bewertung nicht");
    }

    @Test
    void releaseReadsAndWritesAreClientScoped() throws Exception {
        Fixture fixture = fixture("release-client-scope");
        long otherClient = createClient("release-client-scope-foreign");
        repository.freeze(fixture.clientId(), fixture.profileId(), "scope_actor");
        NotFoundException foreignCurrent = assertThrows(NotFoundException.class,
                () -> repository.findCurrent(otherClient, fixture.profileId()));
        assertEquals("PROFILE_NOT_FOUND", foreignCurrent.code(), "fremder Mandant erhält keine Version");
        assertTrue(repository.findCurrentNumbers(otherClient).isEmpty(), "fremder Mandant liest keine Versionsnummern");
        assertTrue(repository.findCurrentReleases(otherClient).isEmpty(), "fremder Mandant liest keine Versionen");
        assertEquals(1, repository.findCurrentReleases(fixture.clientId()).get(fixture.profileId()).releaseNumber(),
                "eigener Mandant liest Nummer und Datum der aktuellen Version");
        long schemaRelease = schemaReleaseId(fixture.schemaId());
        long profileRelease = profileReleaseId(fixture.profileId());
        try (var connection = pool.getConnection()) {
            connection.setAutoCommit(false);
            assertThrows(NotFoundException.class, () -> JdbcCheckProfileRepository.lockProfile(connection, otherClient, fixture.profileId()));
            assertFalse(JdbcProfileReleaseRepository.hasRelease(connection, otherClient, fixture.profileId()));
            assertThrows(NotFoundException.class, () -> JdbcProfileReleaseRepository.readProfileMetadata(connection, otherClient, fixture.profileId()));
            assertEquals(new SchemaContent(List.of(), List.of(), List.of(), List.of(), List.of()),
                    JdbcProfileReleaseRepository.readSchemaContent(connection, otherClient, fixture.schemaId()),
                    "fremder Mandant liest nichts: SchemaContent");
            assertTrue(JdbcProfileReleaseRepository.readCategories(connection, otherClient, fixture.schemaId()).isEmpty(),
                    "fremder Mandant liest nichts: Kategorien");
            assertTrue(JdbcProfileReleaseRepository.readCheckElementTypes(connection, otherClient, fixture.schemaId()).isEmpty(),
                    "fremder Mandant liest nichts: Prüfmerkmaltypen");
            assertTrue(JdbcProfileReleaseRepository.readAssignments(connection, otherClient, fixture.schemaId()).isEmpty(),
                    "fremder Mandant liest nichts: Zuordnungen");
            assertTrue(JdbcProfileReleaseRepository.readUnits(connection, otherClient, fixture.schemaId()).isEmpty(),
                    "fremder Mandant liest nichts: Prüfobjekte");
            assertTrue(JdbcProfileReleaseRepository.readCheckElements(connection, otherClient, fixture.schemaId()).isEmpty(),
                    "fremder Mandant liest nichts: Prüfmerkmale");
            assertEquals(new SchemaContent(List.of(), List.of(), List.of(), List.of(), List.of()),
                    JdbcProfileReleaseRepository.readFrozenSchemaContent(connection, otherClient, schemaRelease),
                    "fremder Mandant liest nichts: eingefrorener Stand (alle fuenf SELECTs)");
            assertEquals(ContentDigest.of(JdbcProfileReleaseRepository.readSchemaContent(connection, fixture.clientId(), fixture.schemaId())),
                    ContentDigest.of(JdbcProfileReleaseRepository.readFrozenSchemaContent(connection, fixture.clientId(), schemaRelease)),
                    "Gegenstueck: Kopie und unveraenderter Entwurf des eigenen Mandanten ergeben denselben Digest");
            assertEquals(ContentDigest.of(fixture.schemaContent()),
                    ContentDigest.of(JdbcProfileReleaseRepository.readFrozenSchemaContent(connection, fixture.clientId(), schemaRelease)));
            assertEquals(new ProfileContent(List.of(), List.of()),
                    JdbcProfileReleaseRepository.readProfileContent(connection, otherClient, fixture.profileId()),
                    "fremder Mandant liest nichts: ProfileContent");
            assertTrue(JdbcProfileReleaseRepository.readQualityElementTypes(connection, otherClient, fixture.profileId()).isEmpty(),
                    "fremder Mandant liest nichts: Qualitätsmerkmaltypen");
            assertTrue(JdbcProfileReleaseRepository.readQualityElements(connection, otherClient, fixture.profileId()).isEmpty(),
                    "fremder Mandant liest nichts: Qualitätsmerkmale");
            assertEquals(0, JdbcProfileReleaseRepository.findSchemaRelease(connection, otherClient, fixture.schemaId(),
                    ContentDigest.of(fixture.schemaContent())), "fremder Mandant liest nichts: Schema-Freigabe");
            assertEquals(0, JdbcProfileReleaseRepository.insertSchemaRelease(connection, otherClient, fixture.schemaId(), "foreign", "0".repeat(64)));
            SchemaContent schema = fixture.schemaContent();
            assertEquals(0, JdbcProfileReleaseRepository.copyCategories(connection, otherClient, schemaRelease, fixture.schemaId(), schema));
            assertEquals(0, JdbcProfileReleaseRepository.copyCheckElementTypes(connection, otherClient, schemaRelease, fixture.schemaId(), schema));
            assertEquals(0, JdbcProfileReleaseRepository.copyAssignments(connection, otherClient, schemaRelease, fixture.schemaId(), schema));
            assertEquals(0, JdbcProfileReleaseRepository.copyUnits(connection, otherClient, schemaRelease, fixture.schemaId(), schema));
            assertEquals(0, JdbcProfileReleaseRepository.copyCheckElements(connection, otherClient, schemaRelease, fixture.schemaId(), schema));
            assertThrows(IllegalStateException.class, () -> JdbcProfileReleaseRepository.insertProfileRelease(connection, otherClient,
                    fixture.profileId(), new JdbcProfileReleaseRepository.ProfileMetadata(fixture.schemaId(), "Profile Before"),
                    schemaRelease, "foreign", "0".repeat(64)));
            assertEquals(0, JdbcProfileReleaseRepository.copyQualityElementTypes(connection, otherClient, profileRelease, fixture.profileContent()));
            assertEquals(0, JdbcProfileReleaseRepository.copyQualityElements(connection, otherClient, profileRelease, schemaRelease, fixture.profileContent()));
            connection.rollback();
        }
        assertEquals(1, countByProfile("profile_release", "origin_profile_id", fixture.profileId()),
                "fremder Mandant darf die vorhandene Version nicht verändern");
    }

    @Test
    void concurrentReleasesAreSerialized() throws Exception {
        Fixture sameProfile = fixture("release-concurrent-same");
        try (var lock = pool.getConnection(); var executor = Executors.newFixedThreadPool(2)) {
            lock.setAutoCommit(false);
            JdbcCheckProfileRepository.lockProfile(lock, sameProfile.clientId(), sameProfile.profileId());
            CountDownLatch started = new CountDownLatch(2);
            var one = executor.submit(() -> freezeAfterStart(sameProfile, started));
            var two = executor.submit(() -> freezeAfterStart(sameProfile, started));
            assertTrue(started.await(3, TimeUnit.SECONDS));
            awaitLockWaits(2);
            lock.commit();
            List<Object> outcomes = List.of(one.get(8, TimeUnit.SECONDS), two.get(8, TimeUnit.SECONDS));
            assertEquals(1, outcomes.stream().filter(result -> result instanceof de.oopexpert.checkit.domain.release.ProfileRelease).count());
            assertEquals(1, outcomes.stream().filter(ReleaseConflictException.class::isInstance).count());
            assertEquals(1, countByProfile("profile_release", "origin_profile_id", sameProfile.profileId()));
        }

        Fixture deleting = fixture("release-concurrent-delete");
        try (var delete = pool.getConnection(); var executor = Executors.newSingleThreadExecutor()) {
            delete.setAutoCommit(false);
            JdbcCheckProfileRepository.lockProfile(delete, deleting.clientId(), deleting.profileId());
            try (var statement = delete.prepareStatement("DELETE FROM quality_element WHERE check_profile_id=?")) {
                statement.setLong(1, deleting.profileId()); statement.executeUpdate();
            }
            try (var statement = delete.prepareStatement("DELETE FROM quality_element_type WHERE check_profile_id=?")) {
                statement.setLong(1, deleting.profileId()); statement.executeUpdate();
            }
            try (var statement = delete.prepareStatement("DELETE FROM check_profile WHERE id=?")) {
                statement.setLong(1, deleting.profileId()); statement.executeUpdate();
            }
            var started = new CountDownLatch(1);
            var release = executor.submit(() -> {
                started.countDown();
                try { repository.freeze(deleting.clientId(), deleting.profileId(), "delete_race_actor"); return null; }
                catch (RuntimeException failure) { return failure; }
            });
            assertTrue(started.await(3, TimeUnit.SECONDS));
            awaitLockWaits(1);
            delete.commit();
            assertTrue(release.get(8, TimeUnit.SECONDS) instanceof ReleaseConflictException);
            assertEquals(0, countByProfile("profile_release", "origin_profile_id", deleting.profileId()));
        }
    }

    @Test
    void schemaReleaseIsReusedForUnchangedStateAndNotForChangedState() throws Exception {
        Fixture fixture = fixture("release-schema-reuse");
        repository.freeze(fixture.clientId(), fixture.profileId(), "schema_actor");
        long firstSchemaRelease = schemaReleaseId(fixture.schemaId());

        String unchangedToken = ChangeToken.of(ContentDigest.of(fixture.schemaContent()),
                ContentDigest.of(fixture.profileContent()), "Profile Before");
        assertThrows(NothingToReleaseException.class,
                () -> repository.freeze(fixture.clientId(), fixture.profileId(), "schema_actor", unchangedToken),
                "unveränderter Stand wird unter der Profilsperre abgelehnt");
        assertEquals(1, countByProfile("profile_release", "origin_profile_id", fixture.profileId()),
                "NothingToRelease legt keine weitere Version an");

        update("UPDATE check_profile SET name='Profile Renamed' WHERE id=?", fixture.profileId());
        var renamed = repository.status(fixture.clientId(), fixture.profileId());
        assertTrue(renamed.profileChanged(), "Umbenennen zählt als Profiländerung");
        assertThrows(DraftChangedException.class,
                () -> repository.freeze(fixture.clientId(), fixture.profileId(), "schema_actor", unchangedToken),
                "Token vor dem Umbenennen ist veraltet");
        update("UPDATE check_profile SET name='Profile Before' WHERE id=?", fixture.profileId());
        var revertedRename = repository.status(fixture.clientId(), fixture.profileId());
        assertFalse(revertedRename.profileChanged(), "Umbenennen und Zurücksetzen zählt nicht als Änderung");
        assertThrows(NothingToReleaseException.class,
                () -> repository.freeze(fixture.clientId(), fixture.profileId(), "schema_actor", unchangedToken),
                "Umbenennen und Zurücksetzen erzeugt keine Version");
        assertEquals(1, countByProfile("profile_release", "origin_profile_id", fixture.profileId()));

        long secondProfile = insertId("INSERT INTO check_profile(check_schema_id,name,name_key,created_by,updated_by) VALUES(?,'Second Profile','second-profile','it','it') RETURNING id", fixture.schemaId());
        repository.freeze(fixture.clientId(), secondProfile, "schema_actor");
        assertEquals(1, count("schema_release", "check_schema_id", fixture.schemaId()), "zweites Profil verwendet denselben Stand");

        update("UPDATE category SET name='Category B' WHERE id=?", fixture.categoryId());
        String viewedBToken = repository.status(fixture.clientId(), fixture.profileId()).changeToken();
        update("UPDATE category SET name='Category C' WHERE id=?", fixture.categoryId());
        assertThrows(DraftChangedException.class,
                () -> repository.freeze(fixture.clientId(), fixture.profileId(), "schema_actor", viewedBToken),
                "veralteter Status erzeugt keine Version");
        assertEquals(1, countByProfile("profile_release", "origin_profile_id", fixture.profileId()));

        update("UPDATE category SET name='Category Before' WHERE id=?", fixture.categoryId());
        assertThrows(NothingToReleaseException.class,
                () -> repository.freeze(fixture.clientId(), fixture.profileId(), "schema_actor", unchangedToken),
                "zurückgesetzter Stand erzeugt keine Version");
        assertEquals(1, count("schema_release", "check_schema_id", fixture.schemaId()), "zurückgesetzter Stand legt keine Kopie an");
        assertEquals(1, countByProfile("profile_release", "origin_profile_id", fixture.profileId()), "kein unverändertes Duplikat");

        update("UPDATE category SET name='Category B' WHERE id=?", fixture.categoryId());
        String changedToken = repository.status(fixture.clientId(), fixture.profileId()).changeToken();
        repository.freeze(fixture.clientId(), fixture.profileId(), "schema_actor", changedToken);
        assertEquals(2, count("schema_release", "check_schema_id", fixture.schemaId()), "geänderter Stand wird neu eingefroren");
        long changedSchemaRelease = number("SELECT max(id) FROM schema_release WHERE check_schema_id=?", fixture.schemaId());
        assertTrue(changedSchemaRelease != firstSchemaRelease);

        update("UPDATE category SET name='Category Before' WHERE id=?", fixture.categoryId());
        repository.freeze(fixture.clientId(), fixture.profileId(), "schema_actor", unchangedToken);
        assertEquals(2, count("schema_release", "check_schema_id", fixture.schemaId()), "A-B-A verwendet den ersten Stand wieder");
        assertEquals(firstSchemaRelease, number("SELECT id FROM schema_release WHERE check_schema_id=? AND content_digest=?",
                fixture.schemaId(), ContentDigest.of(fixture.schemaContent())));
        assertEquals("Category Before", releaseCategoryName(fixture.profileId()));
        assertEquals("Category Before", releaseCategoryName(secondProfile));
        assertEquals(1, number("SELECT count(*) FROM release_category WHERE schema_release_id=?", firstSchemaRelease));
        assertEquals(3, number("SELECT count(*) FROM profile_release WHERE origin_profile_id=?", fixture.profileId()));
    }

    /**
     * Risiko (Altzustand im echten Store): "Aenderungen erkennen" darf den bei der Freigabe gespeicherten Schema-Wert einer
     * Freigabe aus der Zeit vor V26 nicht mehr lesen, sonst meldet jedes Bestandsprofil nach dem Update "geaendert" und
     * laesst sich nicht mehr unveraendert halten; die Ebene muss in die Kopie und in den Inhaltsvergleich eingehen.
     */
    @Test
    void releaseCopiesLevelAndLegacyStoredDigestDoesNotCauseChange() throws Exception {
        Fixture fixture = fixture("release-level-legacy");
        update("UPDATE categorized_check_element_type SET level=4 WHERE id=?", fixture.assignmentId());
        repository.freeze(fixture.clientId(), fixture.profileId(), "level_actor");
        long firstSchemaRelease = schemaReleaseId(fixture.schemaId());
        assertEquals(4, number("SELECT level FROM release_categorized_check_element_type WHERE schema_release_id=?", firstSchemaRelease),
                "AC13: die Kopie traegt die Ebene des Entwurfs zum Zeitpunkt der Freigabe");

        // Altzustand: ein gespeicherter Wert, der zu keinem heutigen Format passt. Der Mechanismus ignoriert ihn.
        update("UPDATE schema_release SET content_digest=repeat('a',64) WHERE check_schema_id=?", fixture.schemaId());
        var legacy = repository.status(fixture.clientId(), fixture.profileId());
        assertFalse(legacy.schemaChanged(), "AC12: Altzustand allein ist keine Schema-Aenderung");
        assertFalse(legacy.profileChanged());
        assertEquals(null, legacy.changeToken());
        assertThrows(NothingToReleaseException.class,
                () -> repository.freeze(fixture.clientId(), fixture.profileId(), "level_actor", levelToken(fixture, 4)),
                "AC12: nichts freizugeben");
        assertEquals(1, countByProfile("profile_release", "origin_profile_id", fixture.profileId()));

        update("UPDATE categorized_check_element_type SET level=6 WHERE id=?", fixture.assignmentId());
        var changed = repository.status(fixture.clientId(), fixture.profileId());
        assertTrue(changed.schemaChanged(), "AC10: geaenderte Ebene ist eine Schema-Aenderung");
        assertFalse(changed.profileChanged());
        var second = repository.freeze(fixture.clientId(), fixture.profileId(), "level_actor", changed.changeToken());
        assertEquals(2, second.releaseNumber(), "AC17: Freigabe nach dem Update gelingt ohne Konflikt");
        assertEquals(2, count("schema_release", "check_schema_id", fixture.schemaId()), "neue Schema-Version statt Wiederverwendung");
        long secondSchemaRelease = number("SELECT max(id) FROM schema_release WHERE check_schema_id=?", fixture.schemaId());
        assertEquals(6, number("SELECT level FROM release_categorized_check_element_type WHERE schema_release_id=?", secondSchemaRelease));
        assertEquals(4, number("SELECT level FROM release_categorized_check_element_type WHERE schema_release_id=?", firstSchemaRelease),
                "die alte Kopie bleibt unveraendert");
        assertFalse(repository.status(fixture.clientId(), fixture.profileId()).schemaChanged());

        update("UPDATE categorized_check_element_type SET level=3 WHERE id=?", fixture.assignmentId());
        assertTrue(repository.status(fixture.clientId(), fixture.profileId()).schemaChanged());
        update("UPDATE categorized_check_element_type SET level=6 WHERE id=?", fixture.assignmentId());
        assertFalse(repository.status(fixture.clientId(), fixture.profileId()).schemaChanged(),
                "AC10: auf den freigegebenen Wert zurueckgesetzt = keine Aenderung");
        assertThrows(NothingToReleaseException.class,
                () -> repository.freeze(fixture.clientId(), fixture.profileId(), "level_actor", levelToken(fixture, 6)));
    }

    /**
     * Risiko: Bereichsregel und Standardwert der Ebene stehen nur in der Datenhaltung (Migration V26), in Entwurf und
     * eingefrorener Kopie; ein Fake kennt weder Standardwert noch Constraint-Namen.
     */
    @Test
    void levelColumnDefaultsToFiveAndRejectsOutOfRangeInDraftAndCopy() throws Exception {
        Fixture fixture = fixture("release-level-column");
        assertEquals(5, number("SELECT level FROM categorized_check_element_type WHERE id=?", fixture.assignmentId()),
                "Entwurf: Zeile ohne Angabe erhaelt Ebene 5");
        long secondType = insertId("INSERT INTO check_element_type(check_schema_id,name,name_key,unit,created_by,updated_by) "
                + "VALUES(?,'Type Two','type-two','m','it','it') RETURNING id", fixture.schemaId());
        assertEquals(5, insertId("INSERT INTO categorized_check_element_type(check_schema_id,category_id,check_element_type_id,importance,created_by,updated_by) "
                + "VALUES(?,?,?,3,'it','it') RETURNING level", fixture.schemaId(), fixture.categoryId(), secondType));
        assertEquals("23514:ck_cct_level", rejection("UPDATE categorized_check_element_type SET level=0 WHERE id=?", fixture.assignmentId()));
        assertEquals("23514:ck_cct_level", rejection("UPDATE categorized_check_element_type SET level=11 WHERE id=?", fixture.assignmentId()));
        assertEquals("accepted", rejection("UPDATE categorized_check_element_type SET level=10 WHERE id=?", fixture.assignmentId()));
        assertEquals("accepted", rejection("UPDATE categorized_check_element_type SET level=1 WHERE id=?", fixture.assignmentId()));

        long release = insertId("INSERT INTO schema_release(check_schema_id,content_digest,created_by) VALUES(?,repeat('b',64),'it') RETURNING id",
                fixture.schemaId());
        long releaseCategory = insertId("INSERT INTO release_category(schema_release_id,origin_id,name) VALUES(?,901,'C') RETURNING id", release);
        long releaseType = insertId("INSERT INTO release_check_element_type(schema_release_id,origin_id,name,unit) VALUES(?,902,'T','m') RETURNING id", release);
        assertEquals(5, insertId("INSERT INTO release_categorized_check_element_type(schema_release_id,origin_id,category_id,check_element_type_id,importance) "
                + "VALUES(?,?,?,?,4) RETURNING level", release, 903, releaseCategory, releaseType), "Kopie: Zeile ohne Angabe erhaelt Ebene 5");
        for (int rejected : new int[] {0, 11}) {
            assertEquals("23514:ck_release_cct_level", rejection("INSERT INTO release_categorized_check_element_type"
                    + "(schema_release_id,origin_id,category_id,check_element_type_id,importance,level) VALUES(?,?,?,?,4," + rejected + ")",
                    release, 904 + rejected, releaseCategory, releaseType), "Kopie weist Ebene " + rejected + " zurueck");
        }
    }

    /**
     * Risiko: Die Pruefung muss die Ebene aus dem EINGEFRORENEN Stand ihrer Version lesen (SQL ueber
     * release_categorized_check_element_type), nie aus dem Entwurf; ein Fake liest nur, was man ihm vorgibt.
     */
    @Test
    void checkSourceReadsFrozenLevelNotDraftLevel() throws Exception {
        Fixture fixture = fixture("release-level-check-source");
        update("UPDATE categorized_check_element_type SET level=2 WHERE id=?", fixture.assignmentId());
        repository.freeze(fixture.clientId(), fixture.profileId(), "level_actor");
        UUID firstCheck = insertCheck(fixture);
        var releaseSource = new JdbcReleaseRequiredRatingSource(source());

        assertEquals(List.of(2), levels(releaseSource, fixture, firstCheck), "Version 1: Ebene der Freigabe");
        update("UPDATE categorized_check_element_type SET level=8 WHERE id=?", fixture.assignmentId());
        assertEquals(List.of(2), levels(releaseSource, fixture, firstCheck), "Aenderung im Entwurf wirkt nicht auf die Pruefung");
        assertEquals(List.of(8), new JdbcRequiredRatingSource(source()).load(fixture.clientId(), fixture.profileId())
                .assignments().stream().map(RequiredRatingSource.Assignment::level).toList(), "Gegenstueck: die Vorschau liest den Entwurf");

        repository.freeze(fixture.clientId(), fixture.profileId(), "level_actor");
        UUID secondCheck = insertCheck(fixture);
        assertEquals(List.of(8), levels(releaseSource, fixture, secondCheck), "Version 2: neue Ebene");
        assertEquals(List.of(2), levels(releaseSource, fixture, firstCheck), "AC11: Pruefung auf Version 1 behaelt ihre Ebene");
    }

    private static List<Integer> levels(JdbcReleaseRequiredRatingSource releaseSource, Fixture fixture, UUID check) {
        RequiredRatingSource loaded = releaseSource.load(fixture.clientId(), check, null);
        List<Integer> ratingLevels = RequiredRatings.compute(loaded).ratings().stream()
                .map(RequiredRatings.RequiredRating::level).distinct().toList();
        assertTrue(loaded.assignments().stream().allMatch(assignment -> ratingLevels.contains(assignment.level())));
        return ratingLevels;
    }

    private static UUID insertCheck(Fixture fixture) throws SQLException {
        UUID id = UUID.randomUUID();
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO check_record(client_id,public_id,profile_release_id,schema_release_id,created_by) "
                        + "SELECT ?,?,p.id,p.schema_release_id,'inspector' FROM profile_release p "
                        + "WHERE p.origin_profile_id=? ORDER BY p.release_number DESC LIMIT 1")) {
            statement.setLong(1, fixture.clientId());
            statement.setObject(2, id);
            statement.setLong(3, fixture.profileId());
            assertEquals(1, statement.executeUpdate());
        }
        return id;
    }

    private static String levelToken(Fixture fixture, int level) {
        SchemaContent schema = fixture.schemaContent();
        var assignment = schema.categorizedCheckElementTypes().getFirst();
        SchemaContent withLevel = new SchemaContent(schema.categories(), schema.checkElementTypes(),
                List.of(new SchemaContent.CategorizedCheckElementType(assignment.id(), assignment.categoryId(),
                        assignment.checkElementTypeId(), assignment.importance(), level)),
                schema.unitsUnderTest(), schema.checkElements());
        return ChangeToken.of(ContentDigest.of(withLevel), ContentDigest.of(fixture.profileContent()), "Profile Before");
    }

    private static String rejection(String sql, long... parameters) {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            for (int i = 0; i < parameters.length; i++) statement.setLong(i + 1, parameters[i]);
            statement.executeUpdate();
            return "accepted";
        } catch (SQLException failure) {
            String constraint = failure instanceof org.postgresql.util.PSQLException postgres && postgres.getServerErrorMessage() != null
                    ? postgres.getServerErrorMessage().getConstraint() : "?";
            return failure.getSQLState() + ":" + constraint;
        }
    }

    private static Fixture fixture(String prefix) throws SQLException {
        long client = createClient(prefix + "-" + UUID.randomUUID());
        long schema = schemaId(client);
        long category = insertId("INSERT INTO category(check_schema_id,name,name_key,created_by,updated_by) VALUES(?, 'Category Before','category-before','it','it') RETURNING id", schema);
        long type = insertId("INSERT INTO check_element_type(check_schema_id,name,name_key,unit,created_by,updated_by) VALUES(?, 'Type Before','type-before','m²','it','it') RETURNING id", schema);
        long assignment = insertId("INSERT INTO categorized_check_element_type(check_schema_id,category_id,check_element_type_id,importance,created_by,updated_by) VALUES(?,?,?,7,'it','it') RETURNING id", schema, category, type);
        long unit = insertId("INSERT INTO unit_under_test(check_schema_id,category_id,name,name_key,created_by,updated_by) VALUES(?,?,'Object Before','object-before','it','it') RETURNING id", schema, category);
        long decimalElement = insertId("INSERT INTO check_element(unit_under_test_id,categorized_check_element_type_id,category_id,default_quantity,created_by,updated_by) VALUES(?,?,?,2.50,'it','it') RETURNING id", unit, assignment, category);
        long secondUnit = insertId("INSERT INTO unit_under_test(check_schema_id,category_id,name,name_key,created_by,updated_by) VALUES(?,?,'Object Two','object-two','it','it') RETURNING id", schema, category);
        long nullElement = insertId("INSERT INTO check_element(unit_under_test_id,categorized_check_element_type_id,category_id,default_quantity,created_by,updated_by) VALUES(?,?,?,NULL,'it','it') RETURNING id", secondUnit, assignment, category);
        long profile = insertId("INSERT INTO check_profile(check_schema_id,name,name_key,created_by,updated_by) VALUES(?,'Profile Before','profile-before','it','it') RETURNING id", schema);
        long qualityType = insertId("INSERT INTO quality_element_type(check_schema_id,check_profile_id,name,name_key,created_by,updated_by) VALUES(?,?, 'Quality Before','quality-before','it','it') RETURNING id", schema, profile);
        long qualityElement = insertId("INSERT INTO quality_element(check_schema_id,check_profile_id,quality_element_type_id,categorized_check_element_type_id,created_by) VALUES(?,?,?,?, 'it') RETURNING id", schema, profile, qualityType, assignment);
        SchemaContent schemaContent = new SchemaContent(List.of(new SchemaContent.Category(category, "Category Before")),
                List.of(new SchemaContent.CheckElementType(type, "Type Before", "m²")),
                List.of(new SchemaContent.CategorizedCheckElementType(assignment, category, type, 7, 5)),
                List.of(new SchemaContent.UnitUnderTest(unit, category, "Object Before"), new SchemaContent.UnitUnderTest(secondUnit, category, "Object Two")),
                List.of(new SchemaContent.CheckElement(decimalElement, unit, assignment, new BigDecimal("2.50")),
                        new SchemaContent.CheckElement(nullElement, secondUnit, assignment, null)));
        ProfileContent profileContent = new ProfileContent(List.of(new ProfileContent.QualityElementType(qualityType, "Quality Before")),
                List.of(new ProfileContent.QualityElement(qualityElement, qualityType, assignment)));
        return new Fixture(client, schema, profile, category, type, assignment, unit, qualityType, schemaContent, profileContent);
    }

    private static void assertSchemaCopy(Fixture fixture) throws SQLException {
        long releaseId = schemaReleaseId(fixture.schemaId());
        assertEquals(fixture.schemaContent().categories().size(), count("release_category", "schema_release_id", releaseId));
        assertEquals(fixture.schemaContent().checkElementTypes().size(), count("release_check_element_type", "schema_release_id", releaseId));
        assertEquals(fixture.schemaContent().categorizedCheckElementTypes().size(), count("release_categorized_check_element_type", "schema_release_id", releaseId));
        assertEquals(fixture.schemaContent().unitsUnderTest().size(), count("release_unit_under_test", "schema_release_id", releaseId));
        assertEquals(fixture.schemaContent().checkElements().size(), count("release_check_element", "schema_release_id", releaseId),
                "Kopie gleich Entwurf: release_check_element");
        assertEquals("Category Before", releaseCategoryName(fixture.profileId()));
        assertEquals("Type Before", releaseCheckTypeName(fixture.profileId()));
        assertEquals("m²", value("SELECT unit FROM release_check_element_type WHERE schema_release_id=?", releaseId));
        assertEquals(7, number("SELECT importance FROM release_categorized_check_element_type WHERE schema_release_id=?", releaseId));
        assertEquals("Object Before", value("SELECT name FROM release_unit_under_test WHERE schema_release_id=?", releaseId));
        assertEquals(new BigDecimal("2.50"), decimal("SELECT default_quantity FROM release_check_element WHERE schema_release_id=? AND default_quantity IS NOT NULL", releaseId));
        assertEquals(null, decimal("SELECT default_quantity FROM release_check_element WHERE schema_release_id=? AND default_quantity IS NULL", releaseId));
    }

    private static void assertProfileCopy(Fixture fixture) throws SQLException {
        long id = profileReleaseId(fixture.profileId());
        assertEquals(1, count("release_quality_element_type", "profile_release_id", id));
        assertEquals(1, count("release_quality_element", "profile_release_id", id));
        assertEquals("Quality Before", value("SELECT name FROM release_quality_element_type WHERE profile_release_id=?", id));
        assertEquals(1, number("SELECT count(*) FROM release_quality_element WHERE profile_release_id=?", id));
        assertEquals("Profile Before", value("SELECT name FROM profile_release WHERE id=?", id));
    }

    private static void mutateDraft(Fixture f) throws SQLException {
        update("UPDATE category SET name='Category After' WHERE id=?", f.categoryId());
        update("UPDATE check_element_type SET name='Type After',unit=NULL WHERE id=?", f.checkTypeId());
        update("UPDATE categorized_check_element_type SET importance=3 WHERE id=?", f.assignmentId());
        update("UPDATE unit_under_test SET name='Object After' WHERE id=?", f.unitId());
        update("UPDATE check_element SET default_quantity=99 WHERE unit_under_test_id=?", f.unitId());
        update("UPDATE quality_element_type SET name='Quality After' WHERE id=?", f.qualityTypeId());
        update("UPDATE check_profile SET name='Profile After' WHERE id=?", f.profileId());
    }

    private static void deleteDraftProfile(long profileId) throws SQLException {
        update("DELETE FROM quality_element WHERE check_profile_id=?", profileId);
        update("DELETE FROM quality_element_type WHERE check_profile_id=?", profileId);
        update("DELETE FROM check_profile WHERE id=?", profileId);
    }

    private static void appendProfileRelease(Fixture fixture) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO profile_release(check_schema_id,schema_release_id,origin_profile_id,release_number,name,content_digest,released_by) "
                        + "VALUES(?,?,?,2,'Profile v2',?,'it')")) {
            statement.setLong(1, fixture.schemaId());
            statement.setLong(2, schemaReleaseId(fixture.schemaId()));
            statement.setLong(3, fixture.profileId());
            statement.setString(4, "2".repeat(64));
            statement.executeUpdate();
        }
    }

    private static Object freezeAfterStart(Fixture fixture, CountDownLatch started) {
        started.countDown();
        try { return repository.freeze(fixture.clientId(), fixture.profileId(), "race_actor"); }
        catch (RuntimeException failure) { return failure; }
    }

    private static void awaitQueryWait(String queryStart) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(6);
        while (System.nanoTime() < deadline) {
            try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                    "SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE ?")) {
                statement.setString(1, queryStart + "%");
                try (var rows = statement.executeQuery()) { if (rows.next()) return; }
            }
            Thread.sleep(20);
        }
        throw new AssertionError("Freigabe erreichte nicht rechtzeitig die erwartete Tabellen-Sperre: " + queryStart);
    }

    private static void awaitLockWaits(int expected) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(6);
        while (System.nanoTime() < deadline) {
            try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                    "SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' "
                            + "AND query LIKE 'SELECT p.id FROM check_profile p JOIN check_schema s%'")) {
                try (var row = statement.executeQuery()) { row.next(); if (row.getInt(1) >= expected) return; }
            }
            Thread.sleep(20);
        }
        throw new AssertionError("Freigabe erreichte nicht die Profil-Zeilensperre");
    }

    private static void installFailingQualityCopyTrigger() throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.createStatement()) {
            statement.execute("CREATE OR REPLACE FUNCTION it_fail_release_copy() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'intentional release copy failure'; END $$");
            statement.execute("CREATE TRIGGER it_fail_release_copy BEFORE INSERT ON release_quality_element FOR EACH ROW EXECUTE FUNCTION it_fail_release_copy()");
        }
    }

    private static void dropFailingQualityCopyTrigger() throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.createStatement()) {
            statement.execute("DROP TRIGGER IF EXISTS it_fail_release_copy ON release_quality_element");
            statement.execute("DROP FUNCTION IF EXISTS it_fail_release_copy()");
        }
    }

    private static String releaseCategoryName(long profileId) throws SQLException {
        return value("SELECT c.name FROM release_category c JOIN profile_release p ON p.schema_release_id=c.schema_release_id WHERE p.origin_profile_id=?", profileId);
    }
    private static String releaseCheckTypeName(long profileId) throws SQLException {
        return value("SELECT t.name FROM release_check_element_type t JOIN profile_release p ON p.schema_release_id=t.schema_release_id WHERE p.origin_profile_id=?", profileId);
    }
    private static long schemaReleaseId(long schemaId) throws SQLException { return number("SELECT id FROM schema_release WHERE check_schema_id=?", schemaId); }
    private static long profileReleaseId(long profileId) throws SQLException { return number("SELECT id FROM profile_release WHERE origin_profile_id=?", profileId); }
    private static int countByProfile(String table, String column, long id) throws SQLException { return count(table, column, id); }
    private static int count(String table, String column, long id) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement("SELECT count(*) FROM " + table + " WHERE " + column + "=?")) {
            statement.setLong(1, id); try (var row = statement.executeQuery()) { row.next(); return row.getInt(1); }
        }
    }
    private static String value(String sql, long parameter) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, parameter); try (var row = statement.executeQuery()) { assertTrue(row.next()); return row.getString(1); }
        }
    }
    private static int number(String sql, long parameter) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, parameter); try (var row = statement.executeQuery()) { assertTrue(row.next()); return row.getInt(1); }
        }
    }
    private static long number(String sql, long first, String second) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, first); statement.setString(2, second);
            try (var row = statement.executeQuery()) { assertTrue(row.next()); return row.getLong(1); }
        }
    }
    private static BigDecimal decimal(String sql, long parameter) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, parameter); try (var row = statement.executeQuery()) { assertTrue(row.next()); return row.getBigDecimal(1); }
        }
    }
    private static void update(String sql, long parameter) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(sql)) { statement.setLong(1, parameter); statement.executeUpdate(); }
    }
    private static long insertId(String sql, long... parameters) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            for (int i = 0; i < parameters.length; i++) statement.setLong(i + 1, parameters[i]);
            try (var row = statement.executeQuery()) { assertTrue(row.next()); return row.getLong(1); }
        }
    }
    private static long createClient(String name) { return new JdbcClientRepository(source()).create(name, ClientName.lookupKey(name), "profile_release_it").id(); }
    private static long schemaId(long clientId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement("SELECT id FROM check_schema WHERE client_id=?")) {
            statement.setLong(1, clientId); try (var row = statement.executeQuery()) { assertTrue(row.next()); return row.getLong(1); }
        }
    }
    private static DataSourcePort source() { return new DataSourcePort() { @Override public DataSource dataSource() { return pool; } }; }

    private record Fixture(long clientId, long schemaId, long profileId, long categoryId, long checkTypeId, long assignmentId,
            long unitId, long qualityTypeId, SchemaContent schemaContent, ProfileContent profileContent) { }
}
