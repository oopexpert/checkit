package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.check.CheckCompletedException;
import de.oopexpert.checkit.domain.check.Check;
import de.oopexpert.checkit.domain.check.CheckEntry;
import de.oopexpert.checkit.domain.check.CheckItemNotFoundException;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;

/** Integrationsrisiko: PostgreSQL-Migrationen, Constraints, Composite-FKs, tenant/owner SQL-Filter und FOR UPDATE-Serialisierung. */
@Tag("integration")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class CheckEntryRepositoryIT {
    private static TestDatabase database;
    private static com.zaxxer.hikari.HikariDataSource pool;
    private static JdbcCheckEntryRepository entries;
    /** Zeilen im Altzustand V24 (Wert und Begruendung), von Methode Order(1) fuer die V25-Pruefung hinterlassen. */
    private static Fixture legacyRatings;

    @BeforeAll
    static void startDatabase() {
        database = SharedPostgres.newDatabase();
        var config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl()); config.setUsername(database.user()); config.setPassword(database.password());
        config.setMaximumPoolSize(8); config.addDataSourceProperty("ApplicationName", "checkit-check-entry-it");
        pool = new com.zaxxer.hikari.HikariDataSource(config);
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").target("20").load().migrate();
        entries = new JdbcCheckEntryRepository(source());
    }

    @AfterAll
    static void closeDatabase() { if (pool != null) pool.close(); }

    @Test
    @Order(1)
    void v21NormalizesReasonedItemLegacyDataAndEnforcesItsCheck() throws Exception {
        Fixture fixture = fixture("entries-v21-legacy");
        Fixture zeroQuantityFixture = fixture("entries-v23-zero-quantity");
        Fixture positiveQuantityFixture = fixture("entries-v23-positive-quantity");
        try (var connection = pool.getConnection();
                var item = connection.prepareStatement("INSERT INTO check_item(check_id,profile_release_id,schema_release_id,unit_id,"
                        + "categorized_check_element_type_id,quantity,reason) SELECT id,profile_release_id,schema_release_id,?,?,3,'alt' "
                        + "FROM check_record WHERE id=?");
                var rating = connection.prepareStatement("INSERT INTO check_rating(check_id,profile_release_id,schema_release_id,unit_id,"
                        + "categorized_check_element_type_id,quality_element_type_id,value) SELECT id,profile_release_id,schema_release_id,?,?,?,1 "
                        + "FROM check_record WHERE id=?")) {
            item.setLong(1, fixture.unitId()); item.setLong(2, fixture.assignmentId()); item.setLong(3, fixture.checkRowId());
            assertEquals(1, item.executeUpdate());
            rating.setLong(1, fixture.unitId()); rating.setLong(2, fixture.assignmentId());
            rating.setLong(3, fixture.qualityId()); rating.setLong(4, fixture.checkRowId());
            assertEquals(1, rating.executeUpdate());
        }
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").target("21").load().migrate();
        try (var connection = pool.getConnection();
                var item = connection.prepareStatement("INSERT INTO check_item(check_id,profile_release_id,schema_release_id,unit_id,"
                        + "categorized_check_element_type_id,quantity) SELECT id,profile_release_id,schema_release_id,?,?,0 FROM check_record WHERE id=?");
                var rating = connection.prepareStatement("INSERT INTO check_rating(check_id,profile_release_id,schema_release_id,unit_id,"
                        + "categorized_check_element_type_id,quality_element_type_id,value) SELECT id,profile_release_id,schema_release_id,?,?,?,0 "
                        + "FROM check_record WHERE id=?")) {
            item.setLong(1, zeroQuantityFixture.unitId()); item.setLong(2, zeroQuantityFixture.assignmentId());
            item.setLong(3, zeroQuantityFixture.checkRowId());
            assertEquals(1, item.executeUpdate());
            rating.setLong(1, zeroQuantityFixture.unitId()); rating.setLong(2, zeroQuantityFixture.assignmentId());
            rating.setLong(3, zeroQuantityFixture.qualityId()); rating.setLong(4, zeroQuantityFixture.checkRowId());
            assertEquals(1, rating.executeUpdate());
        }
        try (var connection = pool.getConnection();
                var item = connection.prepareStatement("INSERT INTO check_item(check_id,profile_release_id,schema_release_id,unit_id,"
                        + "categorized_check_element_type_id,quantity) SELECT id,profile_release_id,schema_release_id,?,?,4 FROM check_record WHERE id=?");
                var value = connection.prepareStatement("INSERT INTO check_rating(check_id,profile_release_id,schema_release_id,unit_id,"
                        + "categorized_check_element_type_id,quality_element_type_id,value) SELECT id,profile_release_id,schema_release_id,?,?,?,1 "
                        + "FROM check_record WHERE id=?");
                var reason = connection.prepareStatement("INSERT INTO check_rating(check_id,profile_release_id,schema_release_id,unit_id,"
                        + "categorized_check_element_type_id,quality_element_type_id,reason) SELECT id,profile_release_id,schema_release_id,?,?,?,'Zeilengrund' "
                        + "FROM check_record WHERE id=?")) {
            item.setLong(1, positiveQuantityFixture.unitId()); item.setLong(2, positiveQuantityFixture.assignmentId());
            item.setLong(3, positiveQuantityFixture.checkRowId());
            assertEquals(1, item.executeUpdate());
            value.setLong(1, positiveQuantityFixture.unitId()); value.setLong(2, positiveQuantityFixture.assignmentId());
            value.setLong(3, positiveQuantityFixture.qualityId()); value.setLong(4, positiveQuantityFixture.checkRowId());
            assertEquals(1, value.executeUpdate());
            reason.setLong(1, positiveQuantityFixture.unitId()); reason.setLong(2, positiveQuantityFixture.assignmentId());
            reason.setLong(3, positiveQuantityFixture.secondQualityId()); reason.setLong(4, positiveQuantityFixture.checkRowId());
            assertEquals(1, reason.executeUpdate());
        }

        Flyway.configure().dataSource(pool).locations("classpath:db/migration").target("24").load().migrate();

        assertEquals(List.of("null:alt"), queryItem(fixture.checkRowId()));
        assertEquals(0, count("check_rating", fixture.checkRowId()), "V21 entfernt Ratings zu begründeten Prüfmerkmalen");
        assertEquals(List.of("null:Menge 0"), queryItem(zeroQuantityFixture.checkRowId()));
        assertEquals(0, countRatings(zeroQuantityFixture.checkRowId(), zeroQuantityFixture.unitId(), zeroQuantityFixture.assignmentId()),
                "Menge-0-Ratings werden wie V21-Begründungen entfernt");
        assertEquals(List.of("4:null"), queryItem(positiveQuantityFixture.checkRowId()),
                "V23 lässt ein Prüfmerkmal mit positiver Menge unverändert");
        assertEquals(List.of("1:null", "null:Zeilengrund"), queryLegacyRatingsForUnit(
                positiveQuantityFixture.checkRowId(), positiveQuantityFixture.unitId()),
                "V23 erhält Wert und Zeilenbegründung bei positiver Menge");
        legacyRatings = positiveQuantityFixture;
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "UPDATE check_item SET reason=NULL,quantity=0 WHERE check_id=? AND unit_id=? AND categorized_check_element_type_id=?")) {
            statement.setLong(1, zeroQuantityFixture.checkRowId()); statement.setLong(2, zeroQuantityFixture.unitId());
            statement.setLong(3, zeroQuantityFixture.assignmentId());
            SQLException failure = assertThrows(SQLException.class, statement::executeUpdate);
            assertEquals("23514", failure.getSQLState(), "direktes SQL darf keine Menge 0 speichern");
        }
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "UPDATE check_item SET quantity=1 WHERE check_id=? AND unit_id=? AND categorized_check_element_type_id=?")) {
            statement.setLong(1, fixture.checkRowId()); statement.setLong(2, fixture.unitId()); statement.setLong(3, fixture.assignmentId());
            SQLException failure = assertThrows(SQLException.class, statement::executeUpdate);
            assertEquals("23514", failure.getSQLState(), "direktes SQL darf Menge und Prüfmerkmal-Begründung nicht kombinieren");
        }
    }

    /**
     * Risiko: Migration V25 mit Bestandszeilen im echten Store und CHECK-Regel der Datenhaltung
     * (zusaetzlich die Volluebernahme der Zeile per {@code ON CONFLICT} im echten Store). Setzt den Altzustand V24 aus
     * {@link #v21NormalizesReasonedItemLegacyDataAndEnforcesItsCheck()} voraus.
     */
    @Test
    @Order(2)
    void v25MigratesRatingRowsToExplicitNotRatedStateAndEnforcesRule() throws Exception {
        assertTrue(legacyRatings != null, "Altzustand V24 stammt aus Methode Order(1)");
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").load().migrate();

        assertEquals(List.of("1:null:false", "null:Zeilengrund:true"),
                queryRatingStates(legacyRatings.checkRowId(), legacyRatings.unitId()),
                "V25: Wertzeile ist bewertet ohne Kommentar, Zeile ohne Wert ist nicht bewertet mit demselben Text");
        CheckEntry migrated = entries.find(new CheckScope(legacyRatings.clientId(), null), legacyRatings.publicId(),
                legacyRatings.unitId(), legacyRatings.assignmentId());
        assertEquals(Map.of(legacyRatings.qualityId(), BigDecimal.ONE), migrated.ratings());
        assertEquals(Map.of(legacyRatings.secondQualityId(), "Zeilengrund"), migrated.notRated());
        assertTrue(migrated.comments().isEmpty(), "Bestand erzeugt keine Kommentare");

        Fixture rules = fixture("entries-v25-rules");
        CheckScope rulesManager = new CheckScope(rules.clientId(), null);
        entries.putQuantity(rulesManager, rules.publicId(), rules.unitId(), rules.assignmentId(), new BigDecimal("3"));
        assertConstraintViolation(() -> insertRawRating(rules, rules.qualityId(), BigDecimal.ONE, "Text", true),
                "nicht bewertet mit Wert muss 23514 liefern");
        assertConstraintViolation(() -> insertRawRating(rules, rules.qualityId(), null, null, true),
                "nicht bewertet ohne Kommentar muss 23514 liefern");
        assertConstraintViolation(() -> insertRawRating(rules, rules.qualityId(), null, null, false),
                "leere Zeile muss 23514 liefern");
        assertConstraintViolation(() -> insertRawRating(rules, rules.qualityId(), BigDecimal.ONE, "   ", false),
                "leerer Kommentar muss 23514 liefern (umbenannte Constraint ck_check_rating_reason wirkt weiter)");
        SQLException withoutState = assertThrows(SQLException.class,
                () -> insertRawRating(rules, rules.qualityId(), BigDecimal.ONE, null, null));
        assertEquals("23502", withoutState.getSQLState(), "ein Schreibmuster ohne not_rated scheitert laut (kein Standardwert)");
        insertRawRating(rules, rules.qualityId(), BigDecimal.ONE, "Kommentar zum Wert", false);
        insertRawRating(rules, rules.secondQualityId(), null, "nur Kommentar", false);
        CheckEntry direct = entries.find(rulesManager, rules.publicId(), rules.unitId(), rules.assignmentId());
        assertEquals(Map.of(rules.qualityId(), BigDecimal.ONE), direct.ratings());
        assertEquals(Map.of(rules.qualityId(), "Kommentar zum Wert", rules.secondQualityId(), "nur Kommentar"), direct.comments());
        assertTrue(direct.notRated().isEmpty());

        Fixture path = fixture("entries-v25-path");
        CheckScope pathManager = new CheckScope(path.clientId(), null);
        long q = path.qualityId();
        entries.putQuantity(pathManager, path.publicId(), path.unitId(), path.assignmentId(), new BigDecimal("3"));
        entries.putRating(pathManager, path.publicId(), path.unitId(), path.assignmentId(), q, new BigDecimal("2"));
        entries.putRatingNote(pathManager, path.publicId(), path.unitId(), path.assignmentId(), q, false, "  Spiegel gesprungen ");
        assertEquals(List.of("2:Spiegel gesprungen:false"), queryRatingStates(path.checkRowId(), path.unitId()),
                "Wert und Kommentar teilen sich eine Zeile");
        CheckEntry both = entries.find(pathManager, path.publicId(), path.unitId(), path.assignmentId());
        assertEquals(Map.of(q, new BigDecimal("2")), both.ratings());
        assertEquals(Map.of(q, "Spiegel gesprungen"), both.comments());

        entries.putRatingNote(pathManager, path.publicId(), path.unitId(), path.assignmentId(), q, true, "Spiegel gesprungen");
        assertEquals(List.of("null:Spiegel gesprungen:true"), queryRatingStates(path.checkRowId(), path.unitId()),
                "nicht bewertet entfernt den Wert, der Text bleibt als Begruendung");
        entries.putRatingNote(pathManager, path.publicId(), path.unitId(), path.assignmentId(), q, false, "Spiegel gesprungen");
        assertEquals(List.of("null:Spiegel gesprungen:false"), queryRatingStates(path.checkRowId(), path.unitId()),
                "Zurueck auf bewertet behaelt den Text als Kommentar, der Wert fehlt");

        entries.putRatings(pathManager, path.publicId(), path.unitId(), path.assignmentId(), Map.of(q, BigDecimal.ONE));
        assertEquals(List.of("1:Spiegel gesprungen:false"), queryRatingStates(path.checkRowId(), path.unitId()),
                "Sammel-PUT uebernimmt die ganze Zeile und erhaelt den Kommentar");
        var clearValue = new java.util.LinkedHashMap<Long, BigDecimal>();
        clearValue.put(q, null);
        entries.putRatings(pathManager, path.publicId(), path.unitId(), path.assignmentId(), clearValue);
        assertEquals(List.of("null:Spiegel gesprungen:false"), queryRatingStates(path.checkRowId(), path.unitId()),
                "Wert leeren laesst den Kommentar stehen");

        entries.putRatingNote(pathManager, path.publicId(), path.unitId(), path.assignmentId(), q, false, "   ");
        assertEquals(List.of(), queryRatingStates(path.checkRowId(), path.unitId()), "ohne Wert und Kommentar entfaellt der Datensatz");
        entries.putRatingNote(pathManager, path.publicId(), path.unitId(), path.assignmentId(), q, false, "Kommentar bleibt");
        entries.putReason(pathManager, path.publicId(), path.unitId(), path.assignmentId(), "Pruefmerkmal ausgeschlossen");
        assertEquals(List.of(), queryRatingStates(path.checkRowId(), path.unitId()),
                "Begruendung am Pruefmerkmal loescht die Zeilenkommentare");
    }

    @Test
    @Order(3)
    void itemReasonDeletesRatingsAtomicallyAndKeepsOtherItems() throws Exception {
        Fixture fixture = fixture("entries-item-reason");
        CheckScope manager = new CheckScope(fixture.clientId(), null);
        long otherAssignment = addOtherAssignment(fixture);
        insertItemAndRating(fixture, otherAssignment, fixture.secondQualityId());
        entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), new BigDecimal("3"));
        entries.putRating(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.qualityId(), BigDecimal.ONE);
        entries.putRatingNote(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.secondQualityId(), true, "Zeilengrund");
        entries.putReason(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), "Grund");
        CheckEntry excluded = entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId());
        assertEquals("Grund", excluded.reason());
        assertEquals(null, excluded.quantity());
        assertTrue(excluded.ratings().isEmpty());
        assertTrue(excluded.notRated().isEmpty());
        CheckEntry untouched = entries.find(manager, fixture.publicId(), fixture.unitId(), otherAssignment);
        assertEquals(new BigDecimal("2"), untouched.quantity());
        assertEquals(Map.of(fixture.secondQualityId(), BigDecimal.ONE), untouched.ratings());

        entries.putReason(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), null);
        entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), new BigDecimal("3"));
        entries.putRating(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.qualityId(), BigDecimal.ONE);
        entries.putRatingNote(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.secondQualityId(), true, "Zeilengrund");

        String triggerFunction = "fail_item_reason_delete_" + fixture.checkRowId();
        String trigger = "fail_item_reason_rating_delete_" + fixture.checkRowId();
        try (var connection = pool.getConnection(); var statement = connection.createStatement()) {
            statement.execute("CREATE FUNCTION " + triggerFunction + "() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN "
                    + "RAISE EXCEPTION 'injected item reason delete failure'; END $$");
            statement.execute("CREATE TRIGGER " + trigger + " BEFORE DELETE ON check_rating FOR EACH ROW EXECUTE FUNCTION "
                    + triggerFunction + "()");
        }
        try {
            assertThrows(IllegalStateException.class, () -> entries.putReason(manager, fixture.publicId(), fixture.unitId(),
                    fixture.assignmentId(), "Grund"));
            CheckEntry rolledBack = entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId());
            assertEquals(new BigDecimal("3"), rolledBack.quantity(), "Fehler beim Löschen rollt auch die Begründung zurück");
            assertEquals(Map.of(fixture.qualityId(), BigDecimal.ONE), rolledBack.ratings(), "Fehler beim Löschen stellt Werte wieder her");
            assertEquals(Map.of(fixture.secondQualityId(), "Zeilengrund"), rolledBack.notRated(), "Fehler stellt Zeilenbegründungen wieder her");
        } finally {
            try (var connection = pool.getConnection(); var statement = connection.createStatement()) {
                statement.execute("DROP TRIGGER " + trigger + " ON check_rating");
                statement.execute("DROP FUNCTION " + triggerFunction + "()");
            }
        }
        entries.putReason(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), "Grund");
        assertTrue(entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()).ratings().isEmpty(),
                "erfolgreiches Prüfmerkmal-Begründen muss alle Ratings dieses Merkmals löschen");
    }

    @Test
    @Order(4)
    void entriesAreBoundToVersionOfCheckAndWritesAreScoped() throws Exception {
        Fixture fixture = fixture("entries-scoped");
        CheckScope manager = new CheckScope(fixture.clientId(), null);
        entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), new BigDecimal("3"));
        var invalidBulk = new java.util.LinkedHashMap<Long, BigDecimal>();
        invalidBulk.put(fixture.qualityId(), new BigDecimal("2"));
        invalidBulk.put(fixture.secondQualityId(), new BigDecimal("4"));
        assertThrows(ValidationException.class, () -> entries.putRatings(manager, fixture.publicId(), fixture.unitId(),
                fixture.assignmentId(), invalidBulk));
        assertTrue(entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()).ratings().isEmpty(),
                "ungueltiges Sammel-PUT speichert keinen vorherigen Wert in PostgreSQL");
        String triggerFunction = "fail_second_check_rating_" + fixture.checkRowId();
        String trigger = "fail_second_check_rating_insert_" + fixture.checkRowId();
        try (var connection = pool.getConnection(); var statement = connection.createStatement()) {
            statement.execute("CREATE FUNCTION " + triggerFunction + "() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN "
                    + "IF NEW.quality_element_type_id = " + fixture.secondQualityId() + " THEN RAISE EXCEPTION 'injected rating write failure'; "
                    + "END IF; RETURN NEW; END $$");
            statement.execute("CREATE TRIGGER " + trigger + " BEFORE INSERT ON check_rating FOR EACH ROW EXECUTE FUNCTION " + triggerFunction + "()");
        }
        try {
            var writeFailureAfterFirstInsert = new java.util.LinkedHashMap<Long, BigDecimal>();
            writeFailureAfterFirstInsert.put(fixture.qualityId(), BigDecimal.ONE);
            writeFailureAfterFirstInsert.put(fixture.secondQualityId(), BigDecimal.ONE);
            assertThrows(IllegalStateException.class, () -> entries.putRatings(manager, fixture.publicId(), fixture.unitId(),
                    fixture.assignmentId(), writeFailureAfterFirstInsert));
            assertTrue(entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()).ratings().isEmpty(),
                    "SQL-Fehler nach dem ersten Insert rollt den gesamten Sammel-PUT zurueck");
        } finally {
            try (var connection = pool.getConnection(); var statement = connection.createStatement()) {
                statement.execute("DROP TRIGGER " + trigger + " ON check_rating");
                statement.execute("DROP FUNCTION " + triggerFunction + "()");
            }
        }

        NotFoundException foreignTenant = assertThrows(NotFoundException.class, () -> entries.putQuantity(new CheckScope(fixture.otherClientId(), null),
                fixture.publicId(), fixture.unitId(), fixture.assignmentId(), BigDecimal.TEN));
        assertEquals("CHECK_NOT_FOUND", foreignTenant.code());
        NotFoundException foreignOwner = assertThrows(NotFoundException.class, () -> entries.putQuantity(new CheckScope(fixture.clientId(), "other-inspector"),
                fixture.publicId(), fixture.unitId(), fixture.assignmentId(), BigDecimal.TEN));
        assertEquals("CHECK_NOT_FOUND", foreignOwner.code());
        assertThrows(CheckItemNotFoundException.class, () -> entries.putQuantity(manager, fixture.publicId(), fixture.otherUnitId(),
                fixture.assignmentId(), BigDecimal.TEN));
        assertThrows(CheckItemNotFoundException.class, () -> entries.putRating(manager, fixture.publicId(), fixture.unitId(),
                fixture.assignmentId(), fixture.otherQualityId(), BigDecimal.ONE));
        assertEquals(new BigDecimal("3"), entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()).quantity());

        try (var connection = pool.getConnection()) {
            long[] version = version(fixture.checkRowId());
            assertEquals(0, JdbcCheckEntryRepository.persistItem(connection, new CheckScope(fixture.otherClientId(), null),
                    fixture.publicId(), fixture.unitId(), fixture.assignmentId(), version, new CheckEntry(new BigDecimal("99"), null, java.util.Map.of())));
            assertEquals(0, JdbcCheckEntryRepository.persistItem(connection, new CheckScope(fixture.clientId(), "not-the-owner"),
                    fixture.publicId(), fixture.unitId(), fixture.assignmentId(), version,
                    new CheckEntry(new BigDecimal("99"), null, java.util.Map.of())));
        }
        assertEquals(new BigDecimal("3"), entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()).quantity(),
                "direkter SQL-Portpfad laesst bei falschem Owner die Zeile unveraendert");

        entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), new BigDecimal("5"));
        entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), null);
        assertTrue(entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()).isEmpty(),
                "leere Menge entfernt den fachlich leeren Zustand");
        assertEquals(0, count("check_item", fixture.checkRowId()));
        entries.putReason(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), "Grund");
        entries.putReason(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), null);
        assertTrue(entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()).isEmpty(),
                "leere Begruendung entfernt das letzte befuellte Feld");
        assertEquals(0, count("check_item", fixture.checkRowId()));
        entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), new BigDecimal("3"));
        entries.putRating(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.qualityId(), BigDecimal.ZERO);
        assertThrows(ValidationException.class,
                () -> entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), BigDecimal.ZERO));
        assertEquals(BigDecimal.ZERO, entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId())
                .ratings().get(fixture.qualityId()), "abgelehnte Menge 0 ändert die vorhandene Bewertung nicht");

        entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), new BigDecimal("3"));
        entries.putRating(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.secondQualityId(), BigDecimal.ONE);
        assertEquals(BigDecimal.ONE, entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId())
                .ratings().get(fixture.secondQualityId()), "Wert ist vor dem Setzen der Zeilenbegründung gespeichert");
        entries.putRatingNote(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.secondQualityId(), true, "Grund A");
        CheckEntry reasonedAfterValue = entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId());
        assertEquals("Grund A", reasonedAfterValue.notRated().get(fixture.secondQualityId()), "Begründung ersetzt den Wert");
        assertTrue(!reasonedAfterValue.ratings().containsKey(fixture.secondQualityId()));
        entries.putRatingNote(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.secondQualityId(), false, null);
        CheckEntry clearedReason = entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId());
        assertTrue(!clearedReason.notRated().containsKey(fixture.secondQualityId()), "Begründung wird zurückgenommen");
        assertTrue(!clearedReason.ratings().containsKey(fixture.secondQualityId()), "Wert kommt nach dem Zurücknehmen nicht zurück");
        entries.putRating(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.secondQualityId(), BigDecimal.ONE);
        assertEquals(BigDecimal.ONE, entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId())
                .ratings().get(fixture.secondQualityId()), "Wert wird nach dem Zurücknehmen neu gesetzt");
        entries.putRatingNote(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.secondQualityId(), true, "Grund A");
        entries.putRatingNote(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.secondQualityId(), true, "Grund B");
        assertEquals("Grund B", entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId())
                .notRated().get(fixture.secondQualityId()), "geänderte Begründung wird aktualisiert");
        var emptyRating = new java.util.LinkedHashMap<Long, BigDecimal>();
        emptyRating.put(fixture.secondQualityId(), null);
        entries.putRatings(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), emptyRating);
        assertEquals("Grund B", entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId())
                .notRated().get(fixture.secondQualityId()), "Begründung bleibt nach Sammel-PUT mit null");
        entries.putRatingNote(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.secondQualityId(), true, "Grund B");
        entries.putRatings(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(),
                java.util.Map.of(fixture.secondQualityId(), BigDecimal.ZERO));
        CheckEntry zeroValue = entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId());
        assertEquals(BigDecimal.ZERO, zeroValue.ratings().get(fixture.secondQualityId()), "0 bei positiver Menge ist ein gültiger Messwert");
        assertTrue(!zeroValue.notRated().containsKey(fixture.secondQualityId()), "Bewertung ersetzt die vorherige Begründung");
        assertEquals("Grund B", zeroValue.comments().get(fixture.secondQualityId()), "der Text bleibt als Kommentar erhalten");

        assertConstraintViolation(() -> insertRawRating(fixture, fixture.secondQualityId(), BigDecimal.ONE, "direct SQL reason", true),
                "Constraint verletzt (23514): nicht bewertet darf keinen Wert haben");
        assertConstraintViolation(() -> insertRawRating(fixture, fixture.secondQualityId(), null, null, false),
                "Constraint verletzt (23514): Wert und Kommentar dürfen nicht gleichzeitig leer sein");
        assertConstraintViolation(() -> insertRawRating(fixture, fixture.secondQualityId(), null, "   ", true),
                "Constraint verletzt (23514): Begründung darf nicht leer sein");
        entries.putRatingNote(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.secondQualityId(), true, "not applicable");
        CheckEntry reasoned = entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId());
        assertEquals("not applicable", reasoned.notRated().get(fixture.secondQualityId()));
        assertTrue(!reasoned.ratings().containsKey(fixture.secondQualityId()));
        entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), new BigDecimal("3"));
        entries.putRating(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.secondQualityId(), BigDecimal.ONE);
        CheckEntry ratedAgain = entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId());
        assertEquals(BigDecimal.ONE, ratedAgain.ratings().get(fixture.secondQualityId()));
        assertTrue(!ratedAgain.notRated().containsKey(fixture.secondQualityId()));
        entries.putRatingNote(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.secondQualityId(), false, null);
        assertEquals(BigDecimal.ONE, entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId())
                .ratings().get(fixture.secondQualityId()), "Begründung leeren löscht keinen Wert");

        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO check_item(check_id,profile_release_id,schema_release_id,unit_id,categorized_check_element_type_id,quantity) "
                        + "VALUES(?,?,?,?,?,1)")) {
            statement.setLong(1, fixture.checkRowId()); statement.setLong(2, fixture.foreignProfileReleaseId());
            statement.setLong(3, fixture.foreignSchemaReleaseId()); statement.setLong(4, fixture.otherUnitId()); statement.setLong(5, fixture.otherAssignmentId());
            SQLException failure = assertThrows(SQLException.class, statement::executeUpdate);
            assertEquals("23503", failure.getSQLState(), "eine Zeile der anderen Version wird durch zusammengesetzten FK abgewiesen");
        }
        assertEquals(1, count("check_item", fixture.checkRowId()));
    }

    @Test
    @Order(5)
    void unitExclusionDeletesOnlyItsOwnStateAtomicallyAndRejectsLowerWrites() throws Exception {
        Fixture fixture = fixture("entries-unit-exclusion");
        CheckScope manager = new CheckScope(fixture.clientId(), null);
        long otherUnit = insert("INSERT INTO release_unit_under_test(schema_release_id,origin_id,category_id,name) "
                + "SELECT schema_release_id,99,category_id,'Other unit' FROM release_unit_under_test WHERE id=? RETURNING id", fixture.unitId());
        long reasonedAssignment = addOtherAssignment(fixture);
        entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), new BigDecimal("3"));
        entries.putRating(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.qualityId(), BigDecimal.ONE);
        entries.putRatingNote(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.secondQualityId(), true, "Zeilengrund");
        entries.putReason(manager, fixture.publicId(), fixture.unitId(), reasonedAssignment, "Merkmal-Grund");
        List<String> originalItems = queryItemsForUnit(fixture.checkRowId(), fixture.unitId());
        List<String> originalRatings = queryRatingsForUnit(fixture.checkRowId(), fixture.unitId());
        insert("INSERT INTO check_item(check_id,profile_release_id,schema_release_id,unit_id,categorized_check_element_type_id,quantity) "
                + "SELECT id,profile_release_id,schema_release_id,?,?,3 FROM check_record WHERE id=? RETURNING check_id",
                otherUnit, fixture.assignmentId(), fixture.checkRowId());
        insert("INSERT INTO check_rating(check_id,profile_release_id,schema_release_id,unit_id,categorized_check_element_type_id,quality_element_type_id,value,not_rated) "
                + "SELECT id,profile_release_id,schema_release_id,?,?,?,1,false FROM check_record WHERE id=? RETURNING check_id",
                otherUnit, fixture.assignmentId(), fixture.qualityId(), fixture.checkRowId());

        String triggerFunction = "fail_unit_exclusion_item_delete_" + fixture.checkRowId();
        String trigger = "fail_unit_exclusion_item_trigger_" + fixture.checkRowId();
        try (var connection = pool.getConnection(); var statement = connection.createStatement()) {
            statement.execute("CREATE FUNCTION " + triggerFunction + "() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN "
                    + "RAISE EXCEPTION 'injected unit exclusion delete failure'; END $$");
            statement.execute("CREATE TRIGGER " + trigger + " BEFORE DELETE ON check_item FOR EACH ROW EXECUTE FUNCTION "
                    + triggerFunction + "()");
        }
        try {
            assertThrows(IllegalStateException.class, () -> entries.putUnitReason(manager, fixture.publicId(), fixture.unitId(), "Grund"));
            assertEquals(0, count("check_unit_exclusion", fixture.checkRowId()), "Fehlschlag rollt den Ausschluss-Eintrag zurück");
            assertEquals(2, countForUnit("check_item", fixture.checkRowId(), fixture.unitId()), "Fehlschlag stellt Menge und Prüfmerkmal-Begründung wieder her");
            assertEquals(2, countForUnit("check_rating", fixture.checkRowId(), fixture.unitId()), "Fehlschlag stellt Wert und Zeilenbegründung wieder her");
            assertEquals(1, countForUnit("check_item", fixture.checkRowId(), otherUnit), "anderes Prüfobjekt bleibt unberührt");
            assertEquals(1, countForUnit("check_rating", fixture.checkRowId(), otherUnit));
        } finally {
            try (var connection = pool.getConnection(); var statement = connection.createStatement()) {
                statement.execute("DROP TRIGGER " + trigger + " ON check_item");
                statement.execute("DROP FUNCTION " + triggerFunction + "()");
            }
        }

        String insertTriggerFunction = "fail_unit_exclusion_insert_" + fixture.checkRowId();
        String insertTrigger = "fail_unit_exclusion_insert_trigger_" + fixture.checkRowId();
        try (var connection = pool.getConnection(); var statement = connection.createStatement()) {
            statement.execute("CREATE FUNCTION " + insertTriggerFunction + "() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN "
                    + "RAISE EXCEPTION 'injected unit exclusion insert failure'; END $$");
            statement.execute("CREATE TRIGGER " + insertTrigger + " BEFORE INSERT ON check_unit_exclusion FOR EACH ROW EXECUTE FUNCTION "
                    + insertTriggerFunction + "()");
        }
        try {
            assertThrows(IllegalStateException.class,
                    () -> entries.putUnitReason(manager, fixture.publicId(), fixture.unitId(), "Grund"));
            assertEquals(0, count("check_unit_exclusion", fixture.checkRowId()), "Fehlschlag rollt den Ausschluss-Eintrag zurück");
            assertEquals(2, countForUnit("check_item", fixture.checkRowId(), fixture.unitId()),
                    "Rollback erhält Menge und Prüfmerkmal-Begründung nach dem fehlgeschlagenen Eintragen");
            assertEquals(2, countForUnit("check_rating", fixture.checkRowId(), fixture.unitId()),
                    "Rollback erhält Werte und Zeilenbegründung nach dem fehlgeschlagenen Eintragen");
            assertEquals(originalItems, queryItemsForUnit(fixture.checkRowId(), fixture.unitId()));
            assertEquals(originalRatings, queryRatingsForUnit(fixture.checkRowId(), fixture.unitId()));
        } finally {
            try (var connection = pool.getConnection(); var statement = connection.createStatement()) {
                statement.execute("DROP TRIGGER " + insertTrigger + " ON check_unit_exclusion");
                statement.execute("DROP FUNCTION " + insertTriggerFunction + "()");
            }
        }

        entries.putUnitReason(manager, fixture.publicId(), fixture.unitId(), "  komplett ausgeschlossen  ");
        assertEquals(1, count("check_unit_exclusion", fixture.checkRowId()));
        assertEquals(0, countForUnit("check_item", fixture.checkRowId(), fixture.unitId()));
        assertEquals(0, countForUnit("check_rating", fixture.checkRowId(), fixture.unitId()));
        assertEquals(1, countForUnit("check_item", fixture.checkRowId(), otherUnit), "anderes Prüfobjekt bleibt unberührt");
        assertEquals(1, countForUnit("check_rating", fixture.checkRowId(), otherUnit));
        CheckEntry excluded = entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId());
        assertEquals("komplett ausgeschlossen", excluded.unitReason());
        entries.putUnitReason(manager, fixture.publicId(), fixture.unitId(), "aktualisierter Ausschlussgrund");
        assertEquals("aktualisierter Ausschlussgrund",
                entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()).unitReason());
        assertUnitExclusionConstraint(fixture, otherUnit, " ", "23514");
        assertUnitExclusionConstraint(fixture, 999_999L, "unbekanntes Prüfobjekt", "23503");
        assertThrows(de.oopexpert.checkit.domain.check.UnitExcludedException.class,
                () -> entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), BigDecimal.ONE));
        assertThrows(de.oopexpert.checkit.domain.check.UnitExcludedException.class,
                () -> entries.putRating(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.qualityId(), BigDecimal.ONE));
        assertThrows(de.oopexpert.checkit.domain.check.UnitExcludedException.class,
                () -> entries.putRatingNote(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), fixture.qualityId(), true, "Grund"));
        assertThrows(de.oopexpert.checkit.domain.check.UnitExcludedException.class,
                () -> entries.putRatings(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(),
                        Map.of(fixture.qualityId(), BigDecimal.ONE)));
        assertThrows(de.oopexpert.checkit.domain.check.UnitExcludedException.class,
                () -> entries.putRatings(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), Map.of()));
        assertEquals(0, countForUnit("check_item", fixture.checkRowId(), fixture.unitId()),
                "leeres Sammel-PUT belegt den SQL-Pfad und legt keine check_item-Zeile an");
        // Die übrigen UnitExcludedException-Aufrufe belegen die gemeinsame Domänenregel; das leere putRatings oben belegt requireUnitIncluded in SQL.
        assertThrows(de.oopexpert.checkit.domain.check.UnitExcludedException.class,
                () -> entries.putReason(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), "Merkmal"));

        Fixture concurrent = fixture("entries-unit-exclusion-lock");
        CheckScope concurrentManager = new CheckScope(concurrent.clientId(), null);
        CountDownLatch exclusionStarted = new CountDownLatch(1);
        try (var lock = pool.getConnection(); var executor = Executors.newSingleThreadExecutor()) {
            lock.setAutoCommit(false);
            try (var statement = lock.prepareStatement("SELECT id FROM check_record WHERE client_id=? AND public_id=? FOR UPDATE")) {
                statement.setLong(1, concurrent.clientId()); statement.setObject(2, concurrent.publicId());
                statement.executeQuery().close();
            }
            var exclusion = executor.submit(() -> {
                exclusionStarted.countDown();
                return entries.putUnitReason(concurrentManager, concurrent.publicId(), concurrent.unitId(), "Gesperrt");
            });
            assertTrue(exclusionStarted.await(3, TimeUnit.SECONDS));
            boolean waitedForCheckLock = awaitCheckLockWait("SELECT id,profile_release_id,schema_release_id,state FROM check_record%");
            lock.commit();
            assertTrue(waitedForCheckLock, "Prüfobjekt-Ausschluss muss auf die Prüfungssperre warten");
            assertEquals("Gesperrt", exclusion.get(8, TimeUnit.SECONDS).unitReason());
        }
        try (var lock = pool.getConnection(); var executor = Executors.newSingleThreadExecutor()) {
            lock.setAutoCommit(false);
            try (var statement = lock.prepareStatement("SELECT id FROM check_record WHERE client_id=? AND public_id=? FOR UPDATE")) {
                statement.setLong(1, concurrent.clientId()); statement.setObject(2, concurrent.publicId());
                statement.executeQuery().close();
            }
            var write = executor.submit(() -> entries.putQuantity(concurrentManager, concurrent.publicId(), concurrent.unitId(),
                    concurrent.assignmentId(), BigDecimal.ONE));
            boolean waitedForExclusion = awaitCheckLockWait("SELECT id,profile_release_id,schema_release_id,state FROM check_record%");
            lock.commit();
            assertTrue(waitedForExclusion, "Schreiber muss nachweislich vor Lesen des Ausschlusses an der Sperre warten");
            var rejected = assertThrows(java.util.concurrent.ExecutionException.class, () -> write.get(8, TimeUnit.SECONDS));
            assertEquals(de.oopexpert.checkit.domain.check.UnitExcludedException.class, rejected.getCause().getClass());
        }

        entries.putUnitReason(manager, fixture.publicId(), fixture.unitId(), null);
        assertEquals(0, count("check_unit_exclusion", fixture.checkRowId()), "Zurücknehmen entfernt nur den Ausschlusszustand");
        assertTrue(entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()).isEmpty(),
                "gelöschte Werte kehren beim Reaktivieren nicht zurück");
    }

    @Test
    @Order(6)
    void quantityChangeAndRatingWriteAreSerialized() throws Exception {
        Fixture fixture = fixture("entries-race");
        CheckScope manager = new CheckScope(fixture.clientId(), null);
        entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), new BigDecimal("3"));
        CountDownLatch started = new CountDownLatch(2);
        try (var lock = pool.getConnection(); var executor = Executors.newFixedThreadPool(2)) {
            lock.setAutoCommit(false);
            try (var statement = lock.prepareStatement("SELECT id FROM check_record WHERE client_id=? AND public_id=? FOR UPDATE")) {
                statement.setLong(1, fixture.clientId()); statement.setObject(2, fixture.publicId()); statement.executeQuery().close();
            }
            var quantity = executor.submit(() -> write(started, () -> entries.putQuantity(manager, fixture.publicId(), fixture.unitId(),
                    fixture.assignmentId(), new BigDecimal("2"))));
            var rating = executor.submit(() -> write(started, () -> entries.putRating(manager, fixture.publicId(), fixture.unitId(),
                    fixture.assignmentId(), fixture.qualityId(), new BigDecimal("3"))));
            assertTrue(started.await(3, TimeUnit.SECONDS));
            boolean lockObserved = awaitCheckLockWait("SELECT id,profile_release_id,schema_release_id,state FROM check_record%");
            lock.commit();
            Object quantityResult = quantity.get(8, TimeUnit.SECONDS);
            Object ratingResult = rating.get(8, TimeUnit.SECONDS);
            assertEquals(1, successes(quantityResult, ratingResult));
            assertEquals(1, rejections(quantityResult, ratingResult));
            assertTrue(lockObserved, "mindestens ein Schreiber muss nachweislich an der check_record-FOR-UPDATE-Anweisung warten");
        }
        CheckEntry result = entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId());
        assertTrue(result.ratings().values().stream().allMatch(value -> value.compareTo(result.quantity()) <= 0), result.toString());
    }

    @Test
    @Order(7)
    void completeWaitsForConcurrentWriteAndRejectsLaterWrites() throws Exception {
        Fixture fixture = fixture("entries-completion-race");
        CheckScope manager = new CheckScope(fixture.clientId(), null);
        entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), BigDecimal.ONE);
        CountDownLatch completeStarted = new CountDownLatch(1);
        try (var lock = pool.getConnection(); var executor = Executors.newFixedThreadPool(2)) {
            lock.setAutoCommit(false);
            try (var statement = lock.prepareStatement("SELECT id FROM check_record WHERE client_id=? AND public_id=? FOR UPDATE")) {
                statement.setLong(1, fixture.clientId()); statement.setObject(2, fixture.publicId()); statement.executeQuery().close();
            }
            try (var statement = lock.prepareStatement("UPDATE check_item SET quantity=2 WHERE check_id=? AND unit_id=? AND categorized_check_element_type_id=?")) {
                statement.setLong(1, fixture.checkRowId()); statement.setLong(2, fixture.unitId());
                statement.setLong(3, fixture.assignmentId()); assertEquals(1, statement.executeUpdate());
            }
            var completion = executor.submit(() -> {
                completeStarted.countDown();
                return repository().complete(manager, fixture.publicId());
            });
            assertTrue(completeStarted.await(3, TimeUnit.SECONDS));
            boolean lockObserved = awaitCheckLockWait("SELECT id,state FROM check_record%");
            lock.commit();
            assertTrue(lockObserved, "Abschluss muss an der ersten SELECT-FOR-UPDATE-Anweisung warten");
            Check completed = completion.get(8, TimeUnit.SECONDS);
            assertEquals(de.oopexpert.checkit.domain.check.CheckState.COMPLETED, completed.state());
            assertTrue(completed.completedAt() != null);
        }
        assertEquals(new BigDecimal("2"), entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()).quantity(),
                "vor dem Abschluss festgehaltener Schreibvorgang bleibt erhalten");

        CheckCompletedException failure = assertThrows(CheckCompletedException.class,
                () -> entries.putQuantity(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(), BigDecimal.TEN));
        assertEquals("CHECK_COMPLETED", failure.getMessage());
        CheckEntry unchanged = entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId());
        assertEquals(new BigDecimal("2"), unchanged.quantity());

        assertThrows(CheckCompletedException.class, () -> entries.putRating(manager, fixture.publicId(), fixture.unitId(),
                fixture.assignmentId(), fixture.qualityId(), BigDecimal.ONE));
        assertEquals(unchanged, entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()));
        assertThrows(CheckCompletedException.class, () -> entries.putReason(manager, fixture.publicId(), fixture.unitId(),
                fixture.assignmentId(), "after completion"));
        assertEquals(unchanged, entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()));
        assertThrows(CheckCompletedException.class, () -> entries.putRatings(manager, fixture.publicId(), fixture.unitId(),
                fixture.assignmentId(), java.util.Map.of(fixture.qualityId(), BigDecimal.ONE)));
        assertEquals(unchanged, entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()));
        assertThrows(CheckCompletedException.class,
                () -> entries.putUnitReason(manager, fixture.publicId(), fixture.unitId(), "nach Abschluss"));
        assertEquals(unchanged, entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()));
        assertThrows(CheckCompletedException.class,
                () -> entries.putRatingNote(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId(),
                        fixture.qualityId(), true, "nach Abschluss"));
        assertEquals(unchanged, entries.find(manager, fixture.publicId(), fixture.unitId(), fixture.assignmentId()));

        Fixture completionWins = fixture("entries-write-after-completion-race");
        CheckScope owner = new CheckScope(completionWins.clientId(), "inspector");
        CountDownLatch writeStarted = new CountDownLatch(1);
        try (var lock = pool.getConnection(); var executor = Executors.newSingleThreadExecutor()) {
            lock.setAutoCommit(false);
            try (var statement = lock.prepareStatement("SELECT id FROM check_record WHERE client_id=? AND public_id=? FOR UPDATE")) {
                statement.setLong(1, completionWins.clientId());
                statement.setObject(2, completionWins.publicId());
                statement.executeQuery().close();
            }
            var write = executor.submit(() -> {
                writeStarted.countDown();
                entries.putQuantity(owner, completionWins.publicId(), completionWins.unitId(), completionWins.assignmentId(), BigDecimal.ONE);
            });
            assertTrue(writeStarted.await(3, TimeUnit.SECONDS));
            boolean lockObserved = awaitCheckLockWait("SELECT id,profile_release_id,schema_release_id,state FROM check_record%");
            try (var statement = lock.prepareStatement("UPDATE check_record SET state='COMPLETED',completed_at=now() WHERE id=?")) {
                statement.setLong(1, completionWins.checkRowId());
                assertEquals(1, statement.executeUpdate());
            }
            lock.commit();
            assertTrue(lockObserved, "Schreiber muss nachweislich an der check_record-FOR-UPDATE-Anweisung warten");
            var writeFailure = assertThrows(java.util.concurrent.ExecutionException.class, () -> write.get(8, TimeUnit.SECONDS));
            assertEquals(CheckCompletedException.class, writeFailure.getCause().getClass());
        }
        assertTrue(entries.find(new CheckScope(completionWins.clientId(), null), completionWins.publicId(), completionWins.unitId(),
                completionWins.assignmentId()).isEmpty(), "wartender Schreiber darf nach konkurrierendem Abschluss keinen Wert speichern");

        Fixture inspectorCompletion = fixture("entries-completion-inspector");
        Check completedByInspector = repository().complete(new CheckScope(inspectorCompletion.clientId(), "inspector"),
                inspectorCompletion.publicId());
        assertEquals(de.oopexpert.checkit.domain.check.CheckState.COMPLETED, completedByInspector.state());
        assertEquals(de.oopexpert.checkit.domain.check.CheckState.COMPLETED,
                repository().find(new CheckScope(inspectorCompletion.clientId(), null), inspectorCompletion.publicId()).orElseThrow().state());

        Fixture foreign = fixture("entries-completion-foreign");
        assertThrows(NotFoundException.class, () -> repository().complete(new CheckScope(foreign.clientId(), "other-inspector"), foreign.publicId()));
        assertThrows(NotFoundException.class, () -> repository().complete(new CheckScope(foreign.otherClientId(), null), foreign.publicId()));
        assertEquals(de.oopexpert.checkit.domain.check.CheckState.OPEN,
                repository().find(new CheckScope(foreign.clientId(), null), foreign.publicId()).orElseThrow().state(),
                "fremde Pruefung bleibt offen");
    }

    private static Object write(CountDownLatch started, Runnable write) {
        started.countDown();
        try { write.run(); return "written"; }
        catch (ValidationException rejected) { return rejected; }
    }

    private static int successes(Object first, Object second) {
        return (first instanceof String ? 1 : 0) + (second instanceof String ? 1 : 0);
    }

    private static int rejections(Object first, Object second) {
        return (first instanceof ValidationException ? 1 : 0) + (second instanceof ValidationException ? 1 : 0);
    }

    private static boolean awaitCheckLockWait(String queryPattern) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (System.nanoTime() < deadline) {
            try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                    "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE ?")) {
                statement.setString(1, queryPattern);
                try (var rows = statement.executeQuery()) { rows.next(); if (rows.getInt(1) > 0) return true; }
            }
            Thread.sleep(20);
        }
        return false;
    }

    private static Fixture fixture(String suffix) throws SQLException {
        String unique = suffix + "-" + UUID.randomUUID();
        long client = new JdbcClientRepository(source()).create(unique, ClientName.lookupKey(unique), "it").id();
        String other = unique + "-foreign";
        long otherClient = new JdbcClientRepository(source()).create(other, ClientName.lookupKey(other), "it").id();
        long schema = schema(client); long foreignSchema = schema(otherClient);
        long schemaRelease = insert("INSERT INTO schema_release(check_schema_id,content_digest,created_by) VALUES(?,?,'it') RETURNING id", schema, "1".repeat(64));
        long foreignSchemaRelease = insert("INSERT INTO schema_release(check_schema_id,content_digest,created_by) VALUES(?,?,'it') RETURNING id", foreignSchema, "2".repeat(64));
        long profile = insert("INSERT INTO check_profile(check_schema_id,name,name_key,created_by,updated_by) VALUES(?,'Profile','profile','it','it') RETURNING id", schema);
        long foreignProfile = insert("INSERT INTO check_profile(check_schema_id,name,name_key,created_by,updated_by) VALUES(?,'Profile','profile','it','it') RETURNING id", foreignSchema);
        long profileRelease = insert("INSERT INTO profile_release(check_schema_id,schema_release_id,origin_profile_id,release_number,name,content_digest,released_by) "
                + "VALUES(?,?,?,1,'Profile',?,'it') RETURNING id", schema, schemaRelease, profile, "3".repeat(64));
        long foreignProfileRelease = insert("INSERT INTO profile_release(check_schema_id,schema_release_id,origin_profile_id,release_number,name,content_digest,released_by) "
                + "VALUES(?,?,?,1,'Profile',?,'it') RETURNING id", foreignSchema, foreignSchemaRelease, foreignProfile, "4".repeat(64));
        long category = insert("INSERT INTO release_category(schema_release_id,origin_id,name) VALUES(?,1,'Category') RETURNING id", schemaRelease);
        long type = insert("INSERT INTO release_check_element_type(schema_release_id,origin_id,name) VALUES(?,1,'Type') RETURNING id", schemaRelease);
        long assignment = insert("INSERT INTO release_categorized_check_element_type(schema_release_id,origin_id,category_id,check_element_type_id,importance) "
                + "VALUES(?,1,?,?,1) RETURNING id", schemaRelease, category, type);
        long unit = insert("INSERT INTO release_unit_under_test(schema_release_id,origin_id,category_id,name) VALUES(?,1,?,'Unit') RETURNING id", schemaRelease, category);
        long otherCategory = insert("INSERT INTO release_category(schema_release_id,origin_id,name) VALUES(?,1,'Category') RETURNING id", foreignSchemaRelease);
        long otherType = insert("INSERT INTO release_check_element_type(schema_release_id,origin_id,name) VALUES(?,1,'Type') RETURNING id", foreignSchemaRelease);
        long otherAssignment = insert("INSERT INTO release_categorized_check_element_type(schema_release_id,origin_id,category_id,check_element_type_id,importance) "
                + "VALUES(?,1,?,?,1) RETURNING id", foreignSchemaRelease, otherCategory, otherType);
        long otherUnit = insert("INSERT INTO release_unit_under_test(schema_release_id,origin_id,category_id,name) VALUES(?,1,?,'Unit') RETURNING id", foreignSchemaRelease, otherCategory);
        long quality = insert("INSERT INTO release_quality_element_type(profile_release_id,origin_id,name) VALUES(?,1,'Quality') RETURNING id", profileRelease);
        long secondQuality = insert("INSERT INTO release_quality_element_type(profile_release_id,origin_id,name) VALUES(?,2,'Second quality') RETURNING id", profileRelease);
        long foreignQuality = insert("INSERT INTO release_quality_element_type(profile_release_id,origin_id,name) VALUES(?,1,'Quality') RETURNING id", foreignProfileRelease);
        insert("INSERT INTO release_quality_element(profile_release_id,schema_release_id,origin_id,quality_element_type_id,categorized_check_element_type_id) "
                + "VALUES(?,?,1,?,?) RETURNING id", profileRelease, schemaRelease, quality, assignment);
        insert("INSERT INTO release_quality_element(profile_release_id,schema_release_id,origin_id,quality_element_type_id,categorized_check_element_type_id) "
                + "VALUES(?,?,2,?,?) RETURNING id", profileRelease, schemaRelease, secondQuality, assignment);
        UUID publicId = UUID.randomUUID();
        new JdbcCheckRepository(source()).putWithStatus(new CheckScope(client, "inspector"), publicId, profile, "inspector");
        long check = checkRow(client);
        return new Fixture(client, otherClient, check, publicId, unit, otherUnit, assignment, otherAssignment, quality, secondQuality,
                foreignQuality, foreignProfileRelease, foreignSchemaRelease);
    }

    private static long schema(long client) throws SQLException { return scalar("SELECT id FROM check_schema WHERE client_id=?", client); }
    private static long checkRow(long client) throws SQLException { return scalar("SELECT id FROM check_record WHERE client_id=?", client); }
    private static long[] version(long checkId) throws SQLException {
        try (var connection=pool.getConnection(); var statement=connection.prepareStatement("SELECT id,profile_release_id,schema_release_id FROM check_record WHERE id=?")) {
            statement.setLong(1,checkId); try(var rows=statement.executeQuery()) { rows.next(); return new long[] {rows.getLong(1),rows.getLong(2),rows.getLong(3)}; }
        }
    }
    private static UUID checkPublicId(long client) throws SQLException {
        try (var connection=pool.getConnection(); var statement=connection.prepareStatement("SELECT public_id FROM check_record WHERE client_id=?")) {
            statement.setLong(1,client); try(var rows=statement.executeQuery()) { rows.next(); return rows.getObject(1,UUID.class); }
        }
    }
    private static long scalar(String sql,long value) throws SQLException {
        try(var connection=pool.getConnection(); var statement=connection.prepareStatement(sql)) {
            statement.setLong(1,value); try(var rows=statement.executeQuery()) { rows.next(); return rows.getLong(1); }
        }
    }
    private static long insert(String sql,Object... values) throws SQLException {
        try(var connection=pool.getConnection(); var statement=connection.prepareStatement(sql)) {
            for(int index=0;index<values.length;index++) statement.setObject(index+1,values[index]);
            try(var rows=statement.executeQuery()) { rows.next(); return rows.getLong(1); }
        }
    }
    private static int count(String table,long checkId) throws SQLException {
        try(var connection=pool.getConnection(); var statement=connection.prepareStatement("SELECT count(*) FROM " + table + " WHERE check_id=?")) {
            statement.setLong(1,checkId); try(var rows=statement.executeQuery()) { rows.next(); return rows.getInt(1); }
        }
    }
    private static int countRatings(long checkId, long unitId, long assignmentId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "SELECT count(*) FROM check_rating WHERE check_id=? AND unit_id=? AND categorized_check_element_type_id=?")) {
            statement.setLong(1, checkId); statement.setLong(2, unitId); statement.setLong(3, assignmentId);
            try (var rows = statement.executeQuery()) { rows.next(); return rows.getInt(1); }
        }
    }
    private static int countForUnit(String table, long checkId, long unitId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "SELECT count(*) FROM " + table + " WHERE check_id=? AND unit_id=?")) {
            statement.setLong(1, checkId); statement.setLong(2, unitId);
            try (var rows = statement.executeQuery()) { rows.next(); return rows.getInt(1); }
        }
    }
    private static void assertUnitExclusionConstraint(Fixture fixture, long unitId, String reason, String sqlState)
            throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO check_unit_exclusion(check_id,profile_release_id,schema_release_id,unit_id,reason) "
                        + "SELECT id,profile_release_id,schema_release_id,?,? FROM check_record WHERE id=?")) {
            statement.setLong(1, unitId); statement.setString(2, reason); statement.setLong(3, fixture.checkRowId());
            SQLException failure = assertThrows(SQLException.class, statement::executeUpdate);
            assertEquals(sqlState, failure.getSQLState());
        }
    }
    private static List<String> queryItem(long checkId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "SELECT COALESCE(quantity::text,'null') || ':' || COALESCE(reason,'null') FROM check_item WHERE check_id=?")) {
            statement.setLong(1, checkId);
            try (var rows = statement.executeQuery()) { return rows.next() ? List.of(rows.getString(1)) : List.of(); }
        }
    }
    private static List<String> queryItemsForUnit(long checkId, long unitId) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "SELECT COALESCE(quantity::text,'null') || ':' || COALESCE(reason,'null') FROM check_item WHERE check_id=? AND unit_id=? "
                        + "ORDER BY categorized_check_element_type_id")) {
            statement.setLong(1, checkId); statement.setLong(2, unitId);
            try (var rows = statement.executeQuery()) {
                var values = new java.util.ArrayList<String>();
                while (rows.next()) values.add(rows.getString(1));
                return List.copyOf(values);
            }
        }
    }
    private static List<String> queryRatingsForUnit(long checkId, long unitId) throws SQLException {
        return queryRatingRows(checkId, unitId, "COALESCE(value::text,'null') || ':' || COALESCE(comment,'null')");
    }
    /** Vor V25: die Textspalte heisst noch {@code reason}. */
    private static List<String> queryLegacyRatingsForUnit(long checkId, long unitId) throws SQLException {
        return queryRatingRows(checkId, unitId, "COALESCE(value::text,'null') || ':' || COALESCE(reason,'null')");
    }
    private static List<String> queryRatingRows(long checkId, long unitId, String expression) throws SQLException {
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "SELECT " + expression + " FROM check_rating WHERE check_id=? AND unit_id=? ORDER BY quality_element_type_id")) {
            statement.setLong(1, checkId); statement.setLong(2, unitId);
            try (var rows = statement.executeQuery()) {
                var values = new java.util.ArrayList<String>();
                while (rows.next()) values.add(rows.getString(1));
                return List.copyOf(values);
            }
        }
    }
    private static void assertConstraintViolation(SqlAction action, String message) throws Exception {
        SQLException failure = assertThrows(SQLException.class, action::run, message);
        assertEquals("23514", failure.getSQLState(), message);
    }
    private static void insertRawRating(Fixture fixture, long qualityId, BigDecimal value, String comment, Boolean notRated)
            throws SQLException {
        String columns = notRated == null ? "value,comment" : "value,comment,not_rated";
        String parameters = notRated == null ? "?,?" : "?,?,?";
        try (var connection = pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO check_rating(check_id,profile_release_id,schema_release_id,unit_id,categorized_check_element_type_id,quality_element_type_id," + columns + ") "
                        + "SELECT id,profile_release_id,schema_release_id,?,?,?," + parameters + " FROM check_record WHERE id=?")) {
            statement.setLong(1, fixture.unitId()); statement.setLong(2, fixture.assignmentId()); statement.setLong(3, qualityId);
            statement.setBigDecimal(4, value); statement.setString(5, comment);
            if (notRated != null) statement.setBoolean(6, notRated);
            statement.setLong(notRated == null ? 6 : 7, fixture.checkRowId());
            statement.executeUpdate();
        }
    }
    private static List<String> queryRatingStates(long checkId, long unitId) throws SQLException {
        return queryRatingRows(checkId, unitId, "COALESCE(value::text,'null') || ':' || COALESCE(comment,'null') || ':' || not_rated");
    }
    private static long addOtherAssignment(Fixture fixture) throws SQLException {
        long type = insert("INSERT INTO release_check_element_type(schema_release_id,origin_id,name) "
                + "SELECT schema_release_id,99,'Other type' FROM release_unit_under_test WHERE id=? RETURNING id", fixture.unitId());
        return insert("INSERT INTO release_categorized_check_element_type(schema_release_id,origin_id,category_id,check_element_type_id,importance) "
                + "SELECT schema_release_id,99,category_id,?,1 FROM release_unit_under_test WHERE id=? RETURNING id", type, fixture.unitId());
    }
    private static void insertItemAndRating(Fixture fixture, long assignmentId, long qualityId) throws SQLException {
        try (var connection = pool.getConnection();
                var item = connection.prepareStatement("INSERT INTO check_item(check_id,profile_release_id,schema_release_id,unit_id,"
                        + "categorized_check_element_type_id,quantity) SELECT id,profile_release_id,schema_release_id,?,?,2 FROM check_record WHERE id=?");
                var rating = connection.prepareStatement("INSERT INTO check_rating(check_id,profile_release_id,schema_release_id,unit_id,"
                        + "categorized_check_element_type_id,quality_element_type_id,value,not_rated) SELECT id,profile_release_id,schema_release_id,?,?,?,1,false "
                        + "FROM check_record WHERE id=?")) {
            item.setLong(1, fixture.unitId()); item.setLong(2, assignmentId); item.setLong(3, fixture.checkRowId());
            assertEquals(1, item.executeUpdate());
            rating.setLong(1, fixture.unitId()); rating.setLong(2, assignmentId); rating.setLong(3, qualityId);
            rating.setLong(4, fixture.checkRowId()); assertEquals(1, rating.executeUpdate());
        }
    }
    @FunctionalInterface private interface SqlAction { void run() throws SQLException; }
    private static DataSourcePort source() { return new DataSourcePort() { @Override public DataSource dataSource() { return pool; } }; }
    private static JdbcCheckRepository repository() { return new JdbcCheckRepository(source()); }
    private record Fixture(long clientId,long otherClientId,long checkRowId,UUID publicId,long unitId,long otherUnitId,long assignmentId,long otherAssignmentId,
            long qualityId,long secondQualityId,long otherQualityId,long foreignProfileReleaseId,long foreignSchemaReleaseId) { }
}
