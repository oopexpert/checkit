package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.QualityElementRepositoryPort;
import de.oopexpert.checkit.QualityElementTypeRepositoryPort;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.schema.CategoryTypeUnknownException;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.schema.Importance;
import de.oopexpert.checkit.domain.schema.Level;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.profile.QualityElementAlreadyExistsException;
import de.oopexpert.checkit.domain.profile.QualityElementNotFoundException;
import de.oopexpert.checkit.domain.profile.QualityElementTypeName;
import de.oopexpert.checkit.domain.profile.QualityElementTypeUnknownException;
import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** PostgreSQL uniquely proves V13 composite constraints, RESTRICT behavior, client-scoped deletion, and the same-cell race. */
@Tag("integration")
class QualityElementRepositoryIT {
    private static TestDatabase database;
    private static com.zaxxer.hikari.HikariDataSource pool;
    private static QualityElementRepositoryPort repository;
    private static CheckProfileRepositoryPort profiles;
    private static QualityElementTypeRepositoryPort qualityTypes;

    @BeforeAll
    static void startDatabase() {
        database = SharedPostgres.newDatabase();
        var config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(8);
        pool = new com.zaxxer.hikari.HikariDataSource(config);
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").load().migrate();
        repository = new JdbcQualityElementRepository(source());
        profiles = new JdbcCheckProfileRepository(source());
        qualityTypes = new JdbcQualityElementTypeRepository(source());
    }

    @AfterAll
    static void closeDatabase() { if (pool != null) pool.close(); }

    @Test
    void compositeKeysEnforceSchemaAndProfileContext() throws SQLException {
        Context first = context("constraint-first", "First");
        Context otherProfile = context(first.clientId(), "Other Profile");
        Context foreign = context("constraint-foreign", "Foreign");
        var qualityType = qualityType(first, "Freundlich");
        var otherProfileType = qualityType(otherProfile, "Fremder Profiltyp");
        var foreignAssignment = assignment(foreign, "Flur", "Sauberkeit");

        var cellAssignment = assignment(first, "Flur", "Sauberkeit");
        repository.create(first.clientId(), first.profileId(), QualityElementTypeName.from("Freundlich"),
                "Flur", "Sauberkeit", "cell_actor");
        assertThrows(QualityElementAlreadyExistsException.class, () -> repository.create(first.clientId(), first.profileId(),
                QualityElementTypeName.from("Freundlich"), "Flur", "Sauberkeit", "duplicate_actor"));
        assertEquals("23505", sqlState(() -> insertRaw(first.profileId(), first.schemaId(), qualityType.id(),
                cellAssignment.id())));

        var profileSchemaAssignment = assignment(first, "Profil-Schema", "Schema-Prüfung");
        var profileSchemaType = qualityType(first, "Schema-Qualität");
        SQLException profileSchemaFailure = sqlFailure(() -> insertRaw(first.profileId(), foreign.schemaId(), profileSchemaType.id(),
                profileSchemaAssignment.id()));
        assertEquals("23503", profileSchemaFailure.getSQLState());
        assertEquals("fk_quality_element_profile_schema", constraintName(profileSchemaFailure));
        assertEquals("PROFILE_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> { throw JdbcQualityElementRepository.mapCreateFailure(profileSchemaFailure); }).code());
        var cctSchemaType = qualityType(first, "Zuordnungs-Schema");
        SQLException cctSchemaFailure = sqlFailure(() -> insertRaw(first.profileId(), first.schemaId(), cctSchemaType.id(), foreignAssignment.id()));
        assertEquals("23503", cctSchemaFailure.getSQLState());
        var wrongProfileAssignment = assignment(first, "Profiltyp-Prüfung", "Fremder Profiltyp");
        SQLException wrongProfileTypeFailure = sqlFailure(() -> insertRaw(first.profileId(), first.schemaId(), otherProfileType.id(),
                wrongProfileAssignment.id()));
        assertEquals("23503", wrongProfileTypeFailure.getSQLState());
        assertEquals("fk_quality_element_cct_schema", constraintName(cctSchemaFailure));
        assertEquals("CATEGORY_TYPE_UNKNOWN", assertThrows(CategoryTypeUnknownException.class,
                () -> { throw JdbcQualityElementRepository.mapCreateFailure(cctSchemaFailure); })
                .fieldErrors().getFirst().code());
        assertEquals("fk_quality_element_type_profile", constraintName(wrongProfileTypeFailure));
        assertEquals("QUALITY_ELEMENT_TYPE_UNKNOWN", assertThrows(QualityElementTypeUnknownException.class,
                () -> { throw JdbcQualityElementRepository.mapCreateFailure(wrongProfileTypeFailure); })
                .fieldErrors().getFirst().code());
    }

    @Test
    void contextResolutionAndReadsAndDeletesAreClientScoped() {
        Context own = context("scope-own", "Own");
        Context anotherProfile = context(own.clientId(), "Another Profile");
        Context foreign = context("scope-foreign", "Foreign");
        assignment(own, "Sanitär", "Sauberkeit");
        new JdbcCategoryRepository(source()).create(own.clientId(), CategoryName.from("Ohne Zuordnung"), "quality_it");
        var foreignAssignment = assignment(foreign, "Flur", "Sauberkeit");
        qualityType(own, "Geruchsfrei");
        qualityType(own, "Sichtbar sauber");
        qualityType(anotherProfile, "Profilfremd");
        qualityType(foreign, "Fremdtyp");
        long ownCount = repository.countByProfile(own.clientId(), own.profileId());
        assertEquals(0, repository.countByProfile(foreign.clientId(), own.profileId()));
        var foreignClientAssignment = assertThrows(CategoryTypeUnknownException.class, () -> repository.create(foreign.clientId(),
                own.profileId(), QualityElementTypeName.from("Geruchsfrei"), "Sanitär", "Sauberkeit", "actor"));
        assertEquals("CATEGORY_TYPE_UNKNOWN", foreignClientAssignment.fieldErrors().getFirst().code());
        assertEquals(ownCount, repository.countByProfile(own.clientId(), own.profileId()));
        var wrongAssignment = assertThrows(CategoryTypeUnknownException.class, () -> repository.create(own.clientId(),
                own.profileId(), QualityElementTypeName.from("Geruchsfrei"), "Flur", "Sauberkeit", "actor"));
        assertEquals("CATEGORY_TYPE_UNKNOWN", wrongAssignment.fieldErrors().getFirst().code());
        var foreignAssignmentAndType = assertThrows(CategoryTypeUnknownException.class, () -> repository.create(own.clientId(),
                own.profileId(), QualityElementTypeName.from("Does Not Exist"), "Flur", "Sauberkeit", "actor"));
        assertEquals("CATEGORY_TYPE_UNKNOWN", foreignAssignmentAndType.fieldErrors().getFirst().code(),
                "Zuordnungskontext wird vor dem QM-Typ aufgelöst");
        var wrongType = assertThrows(QualityElementTypeUnknownException.class, () -> repository.create(own.clientId(),
                own.profileId(), QualityElementTypeName.from("Fremdtyp"), "Sanitär", "Sauberkeit", "actor"));
        assertEquals("QUALITY_ELEMENT_TYPE_UNKNOWN", wrongType.fieldErrors().getFirst().code());
        var wrongProfileType = assertThrows(QualityElementTypeUnknownException.class, () -> repository.create(own.clientId(),
                own.profileId(), QualityElementTypeName.from("Profilfremd"), "Sanitär", "Sauberkeit", "actor"));
        assertEquals("QUALITY_ELEMENT_TYPE_UNKNOWN", wrongProfileType.fieldErrors().getFirst().code());
        assertThrows(NotFoundException.class, () -> repository.readMatrix(foreign.clientId(), own.profileId()));
        assertThrows(QualityElementNotFoundException.class, () -> repository.delete(foreign.clientId(), own.profileId(),
                "Sanitär", "Sauberkeit", QualityElementTypeName.from("Geruchsfrei")));
        assertTrue(repository.findAllByProfile(own.clientId(), own.profileId()).isEmpty());
        assertEquals(0, repository.countByProfile(own.clientId(), own.profileId()));

        var cell = repository.create(own.clientId(), own.profileId(), QualityElementTypeName.from("Geruchsfrei"),
                "Sanitär", "Sauberkeit", "actor");
        assertEquals("Sanitär", cell.category());
        assertTrue(repository.findAllByProfile(foreign.clientId(), own.profileId()).isEmpty());
        assertThrows(QualityElementNotFoundException.class, () -> repository.delete(foreign.clientId(), own.profileId(),
                "Sanitär", "Sauberkeit", QualityElementTypeName.from("Geruchsfrei")));
        assertEquals(1, repository.countByProfile(own.clientId(), own.profileId()), "Zelle des Mandanten bleibt erhalten");
        assignment(own, "Eingang", "Geruch");
        var matrix = repository.readMatrix(own.clientId(), own.profileId());
        var sanitation = matrix.categories().stream().filter(category -> category.name().equals("Sanitär")).findFirst().orElseThrow();
        assertEquals(java.util.List.of("Geruchsfrei"), sanitation.rows().stream()
                .filter(row -> row.checkElementType().equals("Sauberkeit")).findFirst().orElseThrow().selected());
        var entrance = matrix.categories().stream().filter(category -> category.name().equals("Eingang")).findFirst().orElseThrow();
        assertEquals(java.util.List.of(), entrance.rows().getFirst().selected());
        assertTrue(matrix.categories().stream().anyMatch(category -> category.name().equals("Ohne Zuordnung")
                && category.rows().isEmpty()));
        assertDoesNotThrow(() -> repository.delete(own.clientId(), own.profileId(), "  sanitär  ", " SAUBERKEIT ",
                QualityElementTypeName.rehydrate(" GERUCHSFREI ", QualityElementTypeName.lookupKey(" GERUCHSFREI "))));
        assertEquals(0, repository.countByProfile(own.clientId(), own.profileId()));
        assertThrows(QualityElementNotFoundException.class, () -> repository.delete(own.clientId(), own.profileId(),
                "Sanitär", "Sauberkeit", QualityElementTypeName.from("Geruchsfrei")));
    }

    @Test
    void concurrentSameCellCreatesExactlyOneQualityElement() throws Exception {
        Context context = context("race-restrict", "Race");
        var assignment = assignment(context, "Sanitär", "Sauberkeit");
        var qualityType = qualityType(context, "Krümelfrei");
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger created = new AtomicInteger();
        AtomicInteger duplicates = new AtomicInteger();
        AtomicInteger unexpected = new AtomicInteger();
        try (var executor = Executors.newFixedThreadPool(2)) {
            var one = executor.submit(() -> tryCreate(context, start, created, duplicates, unexpected));
            var two = executor.submit(() -> tryCreate(context, start, created, duplicates, unexpected));
            start.countDown();
            one.get();
            two.get();
        }
        assertEquals(1, created.get());
        assertEquals(1, duplicates.get());
        assertEquals(0, unexpected.get());
        var matrix = repository.readMatrix(context.clientId(), context.profileId());
        assertEquals(1, matrix.categories().getFirst().rows().getFirst().selected().size());

        assertEquals("23001", sqlState(() -> delete("DELETE FROM categorized_check_element_type WHERE id=?", assignment.id())));
        assertEquals("23001", sqlState(() -> delete("DELETE FROM quality_element_type WHERE id=?", qualityType.id())));
        assertEquals("23001", sqlState(() -> delete("DELETE FROM check_profile WHERE id=?", context.profileId())));
        assertThrows(ReferenceRestrictedException.class, () -> new JdbcCategoryTypeRepository(source()).delete(
                context.clientId(), assignment.id()));
        assertThrows(ReferenceRestrictedException.class, () -> new JdbcCategoryRepository(source()).deleteWithAssignments(
                context.clientId(), assignment.categoryId()));
        assertEquals(1, repository.countByProfile(context.clientId(), context.profileId()));
        assertStamp(context.clientId(), context.profileId(), assignment.id(), qualityType.id());

        var typeRepository = new JdbcQualityElementTypeRepository(source());
        var labels = typeRepository.findQualityElementLabelsUsing(context.clientId(), context.profileId(), qualityType.id());
        assertEquals(List.of("Sanitär / Sauberkeit"), labels);
        assertThrows(ReferenceRestrictedException.class,
                () -> typeRepository.delete(context.clientId(), context.profileId(), qualityType.id()));
        assertEquals(1, repository.countByProfile(context.clientId(), context.profileId()), "Blockiertes Löschen lässt die Zelle bestehen");
        Context foreign = context("delete-foreign", "Foreign profile");
        assertTrue(typeRepository.findQualityElementLabelsUsing(foreign.clientId(), context.profileId(), qualityType.id()).isEmpty(),
                "Fremder Mandant erhält keine Namen für die aktuelle Kennung");
        assertThrows(NotFoundException.class, () -> typeRepository.delete(foreign.clientId(), context.profileId(), qualityType.id()));
        assertTrue(qualityTypes.findByNameKey(context.clientId(), context.profileId(), qualityType.name().key()).isPresent(),
                "Eigener Typ bleibt beim fremden Löschversuch bestehen");
        var unused = qualityType(context, "Unbenutzt");
        assertDoesNotThrow(() -> typeRepository.delete(context.clientId(), context.profileId(), unused.id()));
        assertTrue(qualityTypes.findByNameKey(context.clientId(), context.profileId(), unused.name().key()).isEmpty());
    }

    private static void tryCreate(Context context, CountDownLatch start, AtomicInteger created, AtomicInteger duplicates,
            AtomicInteger unexpected) {
        try {
            start.await();
            repository.create(context.clientId(), context.profileId(), QualityElementTypeName.from("Krümelfrei"),
                    "Sanitär", "Sauberkeit", "race_actor");
            created.incrementAndGet();
        } catch (QualityElementAlreadyExistsException duplicate) {
            duplicates.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            unexpected.incrementAndGet();
        } catch (RuntimeException failure) {
            unexpected.incrementAndGet();
        }
    }

    private static Context context(String prefix, String profileName) {
        String unique = prefix + "-" + UUID.randomUUID();
        long client = new JdbcClientRepository(source()).create(unique, ClientName.lookupKey(unique), "quality_it").id();
        var profile = profiles.create(client, CheckProfileName.from(profileName), "quality_it");
        return new Context(client, profile.id(), schemaId(profile.id()), -1);
    }

    private static Context context(long clientId, String profileName) {
        var profile = profiles.create(clientId, CheckProfileName.from(profileName + "-" + UUID.randomUUID()), "quality_it");
        return new Context(clientId, profile.id(), schemaId(profile.id()), -1);
    }

    private static de.oopexpert.checkit.domain.profile.QualityElementType qualityType(Context context, String name) {
        return qualityTypes.create(context.clientId(), context.profileId(), QualityElementTypeName.from(name), "quality_it");
    }

    private static Assignment assignment(Context context, String categoryName, String typeName) {
        var category = new JdbcCategoryRepository(source()).create(context.clientId(), CategoryName.from(categoryName), "quality_it");
        var type = new JdbcCheckElementTypeRepository(source()).create(context.clientId(), CheckElementTypeName.from(typeName), "m²", "quality_it");
        var assignment = new JdbcCategoryTypeRepository(source()).create(context.clientId(), category.id(), type,
                Importance.rehydrate(3), Level.rehydrate(5), "quality_it");
        return new Assignment(assignment.id(), category.id());
    }

    private static void insertRaw(long profileId, long schemaId, long typeId, long assignmentId) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("INSERT INTO quality_element(check_schema_id,check_profile_id,"
                        + "quality_element_type_id,categorized_check_element_type_id,created_by) VALUES(?,?,?,?,?)")) {
            statement.setLong(1, schemaId);
            statement.setLong(2, profileId);
            statement.setLong(3, typeId);
            statement.setLong(4, assignmentId);
            statement.setString(5, "direct_sql");
            statement.executeUpdate();
        }
    }

    private static String constraintName(SqlAction action) {
        return constraintName(sqlFailure(action));
    }

    private static String constraintName(SQLException failure) {
        return ((org.postgresql.util.PSQLException) failure).getServerErrorMessage().getConstraint();
    }

    private static SQLException sqlFailure(SqlAction action) {
        return assertThrows(SQLException.class, action::run);
    }

    private static String sqlState(SqlAction action) {
        return assertThrows(SQLException.class, action::run).getSQLState();
    }

    private static void delete(String sql, long id) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, id);
            statement.executeUpdate();
        }
    }

    private static void assertStamp(long clientId, long profileId, long assignmentId, long typeId) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT q.created_at,q.created_by,s.client_id FROM quality_element q "
                        + "JOIN check_schema s ON s.id=q.check_schema_id WHERE q.check_profile_id=? "
                        + "AND q.categorized_check_element_type_id=? AND q.quality_element_type_id=?")) {
            statement.setLong(1, profileId);
            statement.setLong(2, assignmentId);
            statement.setLong(3, typeId);
            try (var row = statement.executeQuery()) {
                assertTrue(row.next());
                assertNotNull(row.getTimestamp("created_at"));
                assertEquals("race_actor", row.getString("created_by"));
                assertEquals(clientId, row.getLong("client_id"));
            }
        }
    }

    private static long schemaId(long profileId) {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement("SELECT check_schema_id FROM check_profile WHERE id=?")) {
            statement.setLong(1, profileId);
            try (var row = statement.executeQuery()) { row.next(); return row.getLong(1); }
        } catch (SQLException failure) { throw new IllegalStateException(failure); }
    }

    private static DataSourcePort source() {
        return new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return pool; } };
    }
    private record Context(long clientId, long profileId, long schemaId, long categoryId) { }
    private record Assignment(long id, long categoryId) { }
    @FunctionalInterface private interface SqlAction { void run() throws SQLException; }
}
