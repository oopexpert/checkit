package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.schema.Importance;
import de.oopexpert.checkit.domain.schema.Level;
import de.oopexpert.checkit.domain.schema.DefaultQuantity;
import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.checkit.domain.profile.QualityElementTypeName;
import de.oopexpert.checkit.domain.schema.UnitUnderTestName;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** Proves the four-table read snapshot and its tenant/profile predicates against PostgreSQL. */
@Tag("integration")
class RequiredRatingSourceIT {
    private static TestDatabase database;
    private static com.zaxxer.hikari.HikariDataSource pool;
    private static DataSourcePort source;
    private static JdbcRequiredRatingSource repository;

    @BeforeAll static void start() {
        database = SharedPostgres.newDatabase();
        var config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        pool = new com.zaxxer.hikari.HikariDataSource(config);
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").load().migrate();
        source = new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return pool; } };
        repository = new JdbcRequiredRatingSource(source);
    }
    @AfterAll static void closeDatabase() { if (pool != null) pool.close(); }

    @Test
    void sourceIsClientAndProfileScopedAndReadsAssignmentsQualitiesAndDefaultQuantities() {
        String suffix = UUID.randomUUID().toString();
        long clientId = new JdbcClientRepository(source).create("required-own-" + suffix,
                ClientName.lookupKey("required-own-" + suffix), "required_it").id();
        long foreignClientId = new JdbcClientRepository(source).create("required-foreign-" + suffix,
                ClientName.lookupKey("required-foreign-" + suffix), "required_it").id();
        var profiles = new JdbcCheckProfileRepository(source);
        var profile = profiles.create(clientId, CheckProfileName.from("Standard"), "required_it");
        var otherProfile = profiles.create(clientId, CheckProfileName.from("Zweitprofil"), "required_it");
        var foreignProfile = profiles.create(foreignClientId, CheckProfileName.from("Fremdprofil"), "required_it");

        var categories = new JdbcCategoryRepository(source);
        var sanitation = categories.create(clientId, CategoryName.from("Sanitär"), "required_it");
        var emptyCategory = categories.create(clientId, CategoryName.from("Leer"), "required_it");
        var noQualityCategory = categories.create(clientId, CategoryName.from("Nur Zweitprofil"), "required_it");
        var types = new JdbcCheckElementTypeRepository(source);
        var cleanType = types.create(clientId, CheckElementTypeName.from("Sauberkeit"), "m²", "required_it");
        var smellType = types.create(clientId, CheckElementTypeName.from("Geruch"), null, "required_it");
        var assignments = new JdbcCategoryTypeRepository(source);
        var cleanAssignment = assignments.create(clientId, sanitation.id(), cleanType, Importance.rehydrate(5), Level.rehydrate(5), "required_it");
        assignments.create(clientId, sanitation.id(), smellType, Importance.rehydrate(3), Level.rehydrate(5), "required_it");
        assignments.create(clientId, noQualityCategory.id(), cleanType, Importance.rehydrate(1), Level.rehydrate(5), "required_it");
        var foreignCategory = categories.create(foreignClientId, CategoryName.from("Fremd"), "required_it");
        var foreignType = types.create(foreignClientId, CheckElementTypeName.from("Fremdtyp"), null, "required_it");
        var foreignAssignment = assignments.create(foreignClientId, foreignCategory.id(), foreignType,
                Importance.rehydrate(2), Level.rehydrate(5), "required_it");

        var units = new JdbcUnitUnderTestRepository(source);
        units.create(clientId, sanitation.id(), UnitUnderTestName.from("WC ohne Prüfmerkmal"), "required_it");
        var wcWithCheck = units.create(clientId, sanitation.id(), UnitUnderTestName.from("WC mit Prüfmerkmal"), "required_it");
        units.create(clientId, noQualityCategory.id(), UnitUnderTestName.from("Fremdes Profil QM"), "required_it");
        units.create(clientId, emptyCategory.id(), UnitUnderTestName.from("Ohne Zuordnung"), "required_it");
        var foreignUnit = units.create(foreignClientId, foreignCategory.id(), UnitUnderTestName.from("Fremder Mandant"), "required_it");

        var qualityTypes = new JdbcQualityElementTypeRepository(source);
        var clean = qualityTypes.create(clientId, profile.id(), QualityElementTypeName.from("sichtbar sauber"), "required_it");
        var cleanOther = qualityTypes.create(clientId, profile.id(), QualityElementTypeName.from("sichtbar ohne Max"), "required_it");
        qualityTypes.create(clientId, otherProfile.id(), QualityElementTypeName.from("fremdes Profil"), "required_it");
        qualityTypes.create(foreignClientId, foreignProfile.id(), QualityElementTypeName.from("fremd"), "required_it");
        var qualities = new JdbcQualityElementRepository(source);
        qualities.create(clientId, profile.id(), QualityElementTypeName.from(clean.name().value()), "Sanitär", "Sauberkeit", "required_it");
        qualities.create(clientId, profile.id(), QualityElementTypeName.from(cleanOther.name().value()), "Sanitär", "Sauberkeit", "required_it");
        qualities.create(clientId, otherProfile.id(), QualityElementTypeName.from("fremdes Profil"),
                "Nur Zweitprofil", "Sauberkeit", "required_it");
        qualities.create(foreignClientId, foreignProfile.id(), QualityElementTypeName.from("fremd"), "Fremd", "Fremdtyp", "required_it");
        new JdbcCheckElementRepository(source).create(clientId, wcWithCheck.id(), cleanAssignment,
                DefaultQuantity.rehydrate(new java.math.BigDecimal("7.125")), "required_it");
        new JdbcCheckElementRepository(source).create(foreignClientId, foreignUnit.id(), foreignAssignment,
                DefaultQuantity.rehydrate(9), "required_it");

        RequiredRatingSource loaded = repository.load(clientId, profile.id());
        assertEquals(4, loaded.units().size());
        assertEquals(3, loaded.assignments().size());
        assertEquals(2, loaded.qualityElements().size());
        assertTrue(loaded.units().stream().noneMatch(unit -> unit.name().equals("Fremder Mandant")));
        assertTrue(loaded.assignments().stream().noneMatch(item -> item.checkElementType().equals("Fremdtyp")));
        assertTrue(loaded.qualityElements().stream().noneMatch(item -> item.qualityElementType().equals("fremdes Profil")));
        assertEquals(1, loaded.checkElements().size());
        assertTrue(loaded.checkElements().stream().noneMatch(item -> item.unitUnderTest().equals("Fremder Mandant")));
        var result = de.oopexpert.checkit.domain.check.RequiredRatings.compute(loaded);
        assertEquals(4, result.ratings().size(), "object without check element still gets required ratings");
        assertEquals(new java.math.BigDecimal("7.125"), loaded.checkElements().stream()
                .filter(item -> item.unitUnderTest().equals("WC mit Prüfmerkmal")).findFirst().orElseThrow().defaultQuantity());
        assertEquals(new java.math.BigDecimal("7.125"), result.ratings().stream().filter(item -> item.unitUnderTest().equals("WC mit Prüfmerkmal"))
                .findFirst().orElseThrow().defaultQuantity());
        assertNull(result.ratings().stream().filter(item -> item.unitUnderTest().equals("WC ohne Prüfmerkmal"))
                .findFirst().orElseThrow().defaultQuantity());
        assertTrue(result.uncovered().stream().anyMatch(unit -> unit.name().equals("Fremdes Profil QM")));
        assertTrue(result.uncovered().stream().anyMatch(unit -> unit.name().equals("Ohne Zuordnung")));
        assertTrue(repository.load(clientId, profile.id()).units().stream()
                .noneMatch(unit -> unit.name().equals("Fremder Mandant")));
        assertTrue(repository.load(clientId, foreignProfile.id()).qualityElements().isEmpty());
    }

    @Test
    void releaseSourceMatchesFrozenDraftAndIgnoresLaterDraftAndOtherVersions() throws Exception {
        String suffix = UUID.randomUUID().toString();
        long clientId = new JdbcClientRepository(source).create("release-own-" + suffix,
                ClientName.lookupKey("release-own-" + suffix), "release_it").id();
        long foreignClientId = new JdbcClientRepository(source).create("release-foreign-" + suffix,
                ClientName.lookupKey("release-foreign-" + suffix), "release_it").id();
        var profiles = new JdbcCheckProfileRepository(source);
        var profile = profiles.create(clientId, CheckProfileName.from("Standard"), "release_it");
        var categories = new JdbcCategoryRepository(source);
        var category = categories.create(clientId, CategoryName.from("Sanitär"), "release_it");
        var type = new JdbcCheckElementTypeRepository(source).create(clientId, CheckElementTypeName.from("Mülleimer"), "Stück", "release_it");
        var assignment = new JdbcCategoryTypeRepository(source).create(clientId, category.id(), type,
                Importance.rehydrate(1), Level.rehydrate(5), "release_it");
        var unit = new JdbcUnitUnderTestRepository(source).create(clientId, category.id(), UnitUnderTestName.from("WC 2"), "release_it");
        new JdbcQualityElementTypeRepository(source).create(clientId, profile.id(), QualityElementTypeName.from("geleert"), "release_it");
        new JdbcQualityElementRepository(source).create(clientId, profile.id(), QualityElementTypeName.from("geleert"),
                "Sanitär", "Mülleimer", "release_it");
        new JdbcCheckElementRepository(source).create(clientId, unit.id(), assignment,
                DefaultQuantity.rehydrate(new java.math.BigDecimal("2.5")), "release_it");

        RequiredRatingSource draftAtRelease = new JdbcRequiredRatingSource(source).load(clientId, profile.id());
        var releases = new JdbcProfileReleaseRepository(source);
        releases.freeze(clientId, profile.id(), "release_it");
        UUID checkId = UUID.randomUUID();
        var check = new JdbcCheckRepository(source).putWithStatus(new de.oopexpert.checkit.domain.check.CheckScope(clientId, "inspector"),
                checkId, profile.id(), "inspector").check();
        var releaseSource = new JdbcReleaseRequiredRatingSource(source);
        var frozen = releaseSource.load(clientId, checkId, "inspector");
        assertEquals(de.oopexpert.checkit.domain.check.RequiredRatings.compute(draftAtRelease),
                de.oopexpert.checkit.domain.check.RequiredRatings.compute(frozen));

        new JdbcQualityElementTypeRepository(source).create(clientId, profile.id(), QualityElementTypeName.from("nach Freigabe"), "release_it");
        new JdbcQualityElementRepository(source).create(clientId, profile.id(), QualityElementTypeName.from("nach Freigabe"),
                "Sanitär", "Mülleimer", "release_it");
        releases.freeze(clientId, profile.id(), "release_it");
        assertEquals(de.oopexpert.checkit.domain.check.RequiredRatings.compute(frozen),
                de.oopexpert.checkit.domain.check.RequiredRatings.compute(releaseSource.load(clientId, checkId, "inspector")),
                "neue Profilversion wird nicht in die alte Prüfung gemischt");

        new JdbcUnitUnderTestRepository(source).create(clientId, category.id(), UnitUnderTestName.from("Draft only"), "release_it");
        releases.freeze(clientId, profile.id(), "release_it");
        assertEquals(de.oopexpert.checkit.domain.check.RequiredRatings.compute(frozen),
                de.oopexpert.checkit.domain.check.RequiredRatings.compute(releaseSource.load(clientId, checkId, "inspector")),
                "bestehender Check bleibt auf seinem Profil- und Schema-Release");
        assertTrue(releaseSource.load(foreignClientId, checkId, "inspector").units().isEmpty(),
                "fremder Mandant erhaelt keinen Versionsinhalt");
        assertTrue(releaseSource.load(clientId, UUID.randomUUID(), "inspector").units().isEmpty(),
                "andere bzw. unbekannte Version wird nicht beigemischt");
        assertEquals(check.id(), checkId);
    }
}
