package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.client.ClientAlreadyExistsException;
import de.oopexpert.checkit.domain.client.ClientContentCounts;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.schema.UnitUnderTestName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.CountDownLatch;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/** Integrationsrisiko: PostgreSQL muss Mandanten-Löschkaskade, Rollback und die Sperre gegen parallele FK-Schreibvorgänge korrekt abbilden. */
@Tag("integration")
class ClientRepositoryIT {
    @Test void findByIdsReturnsOnlyMatchingClientsAndAcceptsEmptyInput() {
        Fixture fixture = fixture();
        var first = fixture.repository.create("Acme", "acme", "security_admin");
        var second = fixture.repository.create("Beta", "beta", "security_admin");

        assertEquals(List.of(first, second), fixture.repository.findByIds(List.of(second.id(), first.id(), 999L)).stream()
                .sorted(java.util.Comparator.comparingLong(de.oopexpert.checkit.domain.client.Client::id)).toList());
        assertTrue(fixture.repository.findByIds(List.of()).isEmpty());
        fixture.close();
    }

    @Test void writesClientAndSchemaStampsInOneTransactionAndDeletesBoth() throws SQLException {
        Fixture fixture = fixture();
        var client = fixture.repository.create("Acme", "acme", "security_admin");
        assertEquals("Acme", fixture.repository.findByNameKey("acme").orElseThrow().name().value());
        assertEquals(1, count(fixture.database, "client"));
        assertEquals(1, count(fixture.database, "check_schema"));
        assertTrue(stampsExist(fixture.database));
        fixture.repository.delete(client.id());
        assertEquals(0, count(fixture.database, "client"));
        assertEquals(0, count(fixture.database, "check_schema"));

        try (var connection = DriverManager.getConnection(fixture.database.jdbcUrl(), fixture.database.user(), fixture.database.password());
                var statement = connection.prepareStatement(
                        "INSERT INTO client (name, name_key, created_by, updated_by) VALUES (?, ?, ?, ?)")) {
            statement.setString(1, ".");
            statement.setString(2, ".");
            statement.setString(3, "security_admin");
            statement.setString(4, "security_admin");
            statement.executeUpdate();
        }
        assertEquals(".", fixture.repository.findByNameKey(".").orElseThrow().name().value());
        assertEquals(".", fixture.repository.findAll().getFirst().name().value());
        fixture.close();
    }

    @Test void uniqueIndexMapsConflictAndConcurrentRaceToDomainConflict() throws Exception {
        Fixture fixture = fixture();
        fixture.repository.create("Acme", "acme", "security_admin");
        assertThrows(ClientAlreadyExistsException.class,
                () -> fixture.repository.create("ACME", "acme", "security_admin"));

        Fixture race = fixture();
        AtomicInteger created = new AtomicInteger();
        AtomicInteger conflicts = new AtomicInteger();
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> tryCreate(race.repository, created, conflicts));
            var second = executor.submit(() -> tryCreate(race.repository, created, conflicts));
            first.get();
            second.get();
        }
        assertEquals(1, created.get());
        assertEquals(1, conflicts.get());
        assertEquals(1, count(race.database, "client"));
        assertEquals(1, count(race.database, "check_schema"));
        fixture.close();
        race.close();
    }

    @Test void versionedRenameHandlesConcurrencyCollisionsAndAuditStamps() throws Exception {
        Fixture fixture = fixture();
        var firstClient = fixture.repository.create("First", "first", "security_admin");
        var before = auditStamps(fixture.database, firstClient.id());
        AtomicInteger renamed = new AtomicInteger();
        AtomicInteger versionConflicts = new AtomicInteger();
        java.util.concurrent.CopyOnWriteArrayList<Long> versions = new java.util.concurrent.CopyOnWriteArrayList<>();
        CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> tryRename(fixture.repository, firstClient.id(), "One", "one", start,
                    renamed, versionConflicts, versions));
            var second = executor.submit(() -> tryRename(fixture.repository, firstClient.id(), "Two", "two", start,
                    renamed, versionConflicts, versions));
            start.countDown();
            first.get();
            second.get();
        }
        assertEquals(1, renamed.get(), "returned versions=" + versions);
        assertEquals(1, versionConflicts.get());
        assertEquals(1, fixture.repository.findById(firstClient.id()).orElseThrow().version());
        var after = auditStamps(fixture.database, firstClient.id());
        assertEquals("security_admin", after.updatedBy());
        assertTrue(after.updatedAt().after(before.createdAt()), "updated_at must advance beyond created_at");
        assertTrue(after.updatedAt().after(before.updatedAt()), "updated_at must advance after a rename");

        fixture.repository.create("Taken", "taken", "security_admin");
        var current = fixture.repository.findById(firstClient.id()).orElseThrow();
        assertThrows(ClientAlreadyExistsException.class,
                () -> fixture.repository.rename(current.id(), "Taken", "taken", "security_admin", current.version()));

        Fixture collision = fixture();
        var left = collision.repository.create("Left", "left", "security_admin");
        var right = collision.repository.create("Right", "right", "security_admin");
        AtomicInteger collisionRenames = new AtomicInteger();
        AtomicInteger collisionConflicts = new AtomicInteger();
        CountDownLatch collisionStart = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> tryCollisionRename(collision.repository, left.id(), collisionStart,
                    collisionRenames, collisionConflicts));
            var second = executor.submit(() -> tryCollisionRename(collision.repository, right.id(), collisionStart,
                    collisionRenames, collisionConflicts));
            collisionStart.countDown();
            first.get();
            second.get();
        }
        assertEquals(1, collisionRenames.get());
        assertEquals(1, collisionConflicts.get());

        var auditedClient = fixture.repository.create("Original", "original", "security_admin");
        var auditBefore = auditStamps(fixture.database, auditedClient.id());
        var auditedRename = fixture.repository.rename(auditedClient.id(), "Renamed", "renamed", "other_admin",
                auditedClient.version());
        var auditAfter = auditStamps(fixture.database, auditedClient.id());
        assertEquals("other_admin", auditAfter.updatedBy());
        assertTrue(auditAfter.updatedAt().after(auditBefore.createdAt()), "updated_at must advance beyond created_at");
        assertTrue(auditAfter.updatedAt().after(auditBefore.updatedAt()), "updated_at must advance after a rename");
        assertEquals(1, auditedRename.version());

        var sameVersionClient = fixture.repository.create("Same Version First", "same-version-first", "security_admin");
        AtomicInteger versionedRenames = new AtomicInteger();
        AtomicInteger versionedConflicts = new AtomicInteger();
        CountDownLatch versionedStart = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> tryVersionedRename(fixture.repository, sameVersionClient.id(), "Version One",
                    versionedStart, versionedRenames, versionedConflicts));
            var second = executor.submit(() -> tryVersionedRename(fixture.repository, sameVersionClient.id(), "Version Two",
                    versionedStart, versionedRenames, versionedConflicts));
            versionedStart.countDown();
            first.get();
            second.get();
        }
        assertEquals(1, versionedRenames.get());
        assertEquals(1, versionedConflicts.get(), "UPDATE must reject a second write with the stale expected version");
        assertThrows(NotFoundException.class,
                () -> fixture.repository.rename(auditedClient.id() + 100, "Missing", "missing", "other_admin", 0));
        assertThrows(VersionConflictException.class,
                () -> fixture.repository.rename(auditedClient.id(), "Stale", "stale", "other_admin", 0));
        fixture.close();
        collision.close();
    }

    @Test
    void clientDeletionRemovesEverythingAndRollsBack() throws Exception {
        Fixture fixture = fixture();
        var client = fixture.repository.create("Delete Client", "delete-client", "security_admin");
        var categories = new JdbcCategoryRepository(source(fixture));
        var types = new JdbcCheckElementTypeRepository(source(fixture));
        var units = new JdbcUnitUnderTestRepository(source(fixture));
        var assignments = new JdbcCategoryTypeRepository(source(fixture));
        var checkElements = new JdbcCheckElementRepository(source(fixture));
        var profiles = new JdbcCheckProfileRepository(source(fixture));
        var qualityTypes = new JdbcQualityElementTypeRepository(source(fixture));
        var qualityElements = new JdbcQualityElementRepository(source(fixture));
        var category = categories.create(client.id(), CategoryName.from("Category"), "actor");
        var type = types.create(client.id(), CheckElementTypeName.from("Type"), "unit", "actor");
        var unit = units.create(client.id(), category.id(), UnitUnderTestName.from("Unit"), "actor");
        var assignment = assignments.create(client.id(), category.id(), type,
                de.oopexpert.checkit.domain.schema.Importance.rehydrate(3), de.oopexpert.checkit.domain.schema.Level.rehydrate(5), "actor");
        checkElements.create(client.id(), unit.id(), assignment, de.oopexpert.checkit.domain.schema.DefaultQuantity.rehydrate(5), "actor");
        var profile = profiles.create(client.id(), de.oopexpert.checkit.domain.profile.CheckProfileName.from("Inspection Profile"), "actor");
        qualityTypes.create(client.id(), profile.id(), de.oopexpert.checkit.domain.profile.QualityElementTypeName.from("Quality"), "actor");
        qualityElements.create(client.id(), profile.id(), de.oopexpert.checkit.domain.profile.QualityElementTypeName.from("Quality"),
                "Category", "Type", "actor");
        var releaseRepository = new JdbcProfileReleaseRepository(source(fixture));
        releaseRepository.freeze(client.id(), profile.id(), "actor");
        var checkRepository = new JdbcCheckRepository(source(fixture));
        checkRepository.putWithStatus(new de.oopexpert.checkit.domain.check.CheckScope(client.id(), "actor"), UUID.randomUUID(),
                profile.id(), "actor");
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO check_unit_exclusion(check_id,profile_release_id,schema_release_id,unit_id,reason) "
                        + "SELECT cr.id,cr.profile_release_id,cr.schema_release_id,ru.id,'ausgeschlossen' FROM check_record cr "
                        + "JOIN release_unit_under_test ru ON ru.schema_release_id=cr.schema_release_id WHERE cr.client_id=?")) {
            statement.setLong(1, client.id());
            assertEquals(1, statement.executeUpdate());
        }
        assertEquals(new ClientContentCounts(1, 1, 1, 1, 1, 1), fixture.repository.countContent(client.id()));
        var other = fixture.repository.create("Other Delete Client", "other-delete-client", "actor");
        var otherCategory = categories.create(other.id(), CategoryName.from("Other Category"), "actor");
        var otherType = types.create(other.id(), CheckElementTypeName.from("Other Type"), "unit", "actor");
        var otherUnit = units.create(other.id(), otherCategory.id(), UnitUnderTestName.from("Other Unit"), "actor");
        var otherAssignment = assignments.create(other.id(), otherCategory.id(), otherType,
                de.oopexpert.checkit.domain.schema.Importance.rehydrate(3), de.oopexpert.checkit.domain.schema.Level.rehydrate(5), "actor");
        checkElements.create(other.id(), otherUnit.id(), otherAssignment,
                de.oopexpert.checkit.domain.schema.DefaultQuantity.rehydrate(5), "actor");
        var otherProfile = profiles.create(other.id(), de.oopexpert.checkit.domain.profile.CheckProfileName.from("Other Profile"), "actor");
        qualityTypes.create(other.id(), otherProfile.id(), de.oopexpert.checkit.domain.profile.QualityElementTypeName.from("Other Quality"), "actor");
        qualityElements.create(other.id(), otherProfile.id(), de.oopexpert.checkit.domain.profile.QualityElementTypeName.from("Other Quality"),
                "Other Category", "Other Type", "actor");
        releaseRepository.freeze(other.id(), otherProfile.id(), "actor");
        checkRepository.putWithStatus(new de.oopexpert.checkit.domain.check.CheckScope(other.id(), "actor"), UUID.randomUUID(),
                otherProfile.id(), "actor");
        assertDeleteHelpersAreTenantScoped(fixture, client.id(), other.id(), otherCategory.id());
        String table = "it_release_client_ref_" + UUID.randomUUID().toString().replace("-", "");
        createClientRestrictTable(fixture, table, client.id());
        try {
            IllegalStateException failure = assertThrows(IllegalStateException.class,
                    () -> fixture.repository.deleteWithSchema(client.id()));
            assertTrue(failure.getCause() instanceof SQLException);
            assertEquals("23001", ((SQLException) failure.getCause()).getSQLState());
            assertTrue(clientExists(fixture, client.id()));
            assertEquals(1, countChecks(fixture, client.id()), "Rollback: Pruefung bleibt");
            assertEquals(1, countUnitExclusionsForClient(fixture, client.id()), "Rollback stellt Prüfobjekt-Ausschluss wieder her");
            assertEquals(1, countForClient(fixture, "category", client.id()));
            assertEquals(1, countForClient(fixture, "check_profile", client.id()));
            assertEquals(1, countForClient(fixture, "profile_release", client.id()));
            assertEquals(1, countForClient(fixture, "schema_release", client.id()));
            assertEquals(1, countForClient(fixture, "check_element_type", client.id()));
            assertEquals(1, countForClient(fixture, "unit_under_test", client.id()));
            assertEquals(1, countForClient(fixture, "categorized_check_element_type", client.id()));
            assertEquals(1, countForClient(fixture, "quality_element", "check_profile", "check_profile_id", "check_schema_id", client.id()));
            assertEquals(1, countForClient(fixture, "quality_element_type", "check_profile", "check_profile_id", "check_schema_id", client.id()));
            assertEquals(1, countForSchemaRelease(fixture, "release_check_element", client.id()));
            assertEquals(1, countForSchemaRelease(fixture, "release_unit_under_test", client.id()));
            assertEquals(1, countForSchemaRelease(fixture, "release_categorized_check_element_type", client.id()));
            assertEquals(1, countForSchemaRelease(fixture, "release_category", client.id()));
            assertEquals(1, countForSchemaRelease(fixture, "release_check_element_type", client.id()));

            dropClientRestrictTable(fixture, table);
            insertAssignmentLog(fixture, client.id());
            fixture.repository.deleteWithSchema(client.id());
            assertFalse(clientExists(fixture, client.id()));
            assertFalse(schemaExists(fixture, client.id()));
            assertEquals(0, countChecks(fixture, client.id()), "Pruefungen des Mandanten sind mitgeloescht");
            assertEquals(0, countUnitExclusionsForClient(fixture, client.id()), "Prüfobjekt-Ausschluss wird mit Mandant gelöscht");
            assertEquals(1, countChecks(fixture, other.id()), "Pruefungen anderer Mandanten bleiben");
            assertEquals(1, count(fixture.database, "assignment_log"));
            assertEquals("delete-client", fixture.repository.create("Delete Client", "delete-client", "actor").name().key());
            assertTrue(clientExists(fixture, other.id()));
            assertEquals(1, countForClient(fixture, "category", other.id()));
            assertEquals(1, countForClient(fixture, "check_element_type", other.id()));
            assertEquals(1, countForClient(fixture, "unit_under_test", other.id()));
            assertEquals(1, countForClient(fixture, "check_profile", other.id()));
            assertEquals(1, countForClient(fixture, "profile_release", other.id()));
            assertEquals(1, countForClient(fixture, "schema_release", other.id()));
            assertEquals(1, countForClient(fixture, "categorized_check_element_type", other.id()));
            assertEquals(1, countForTenant(fixture, "check_element", "unit_under_test", "unit_under_test_id", other.id()));
            assertEquals(1, countForClient(fixture, "quality_element", "check_profile", "check_profile_id",
                    "check_schema_id", other.id()));
            assertEquals(1, countForClient(fixture, "quality_element_type", "check_profile", "check_profile_id",
                    "check_schema_id", other.id()));
            assertEquals(1, countForClient(fixture, "release_quality_element", "profile_release", "profile_release_id",
                    "schema_release_id", other.id()));
            try (var connection = fixture.pool.getConnection()) {
                assertEquals(1, countForProfileRelease(connection, "release_quality_element_type", other.id()));
            }
            assertEquals(1, countForTenant(fixture, "release_check_element", "schema_release", "schema_release_id", other.id()));
            assertEquals(1, countForSchemaRelease(fixture, "release_unit_under_test", other.id()));
            assertEquals(1, countForSchemaRelease(fixture, "release_categorized_check_element_type", other.id()));
            assertEquals(1, countForSchemaRelease(fixture, "release_category", other.id()));
            assertEquals(1, countForSchemaRelease(fixture, "release_check_element_type", other.id()));
        } finally {
            dropClientRestrictTable(fixture, table);
            fixture.close();
        }
    }

    @Test
    void cascadeCoversEveryTableWithClientPath() throws Exception {
        Fixture fixture = fixture();
        String sql = "WITH RECURSIVE path(oid) AS (SELECT to_regclass('client')::oid "
                + "UNION SELECT c.conrelid FROM pg_constraint c JOIN path p ON c.confrelid = p.oid WHERE c.contype = 'f') "
                + "SELECT cl.relname FROM path p JOIN pg_class cl ON cl.oid = p.oid";
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(sql);
                var rows = statement.executeQuery()) {
            java.util.Set<String> withClientPath = new java.util.TreeSet<>();
            while (rows.next()) withClientPath.add(rows.getString(1));
            java.util.Set<String> cascade = new java.util.TreeSet<>(JdbcClientRepository.cascadeTables());
            java.util.Set<String> missing = new java.util.TreeSet<>(withClientPath);
            missing.removeAll(cascade);
            java.util.Set<String> stale = new java.util.TreeSet<>(cascade);
            stale.removeAll(withClientPath);
            assertTrue(missing.isEmpty(), "Tabellen mit Fremdschluesselpfad zu client ohne Eintrag in der Kaskade "
                    + "(JdbcClientRepository.CASCADE): " + missing);
            assertTrue(stale.isEmpty(), "Kaskadeneintraege ohne Tabelle mit Fremdschluesselpfad zu client: " + stale);
            assertFalse(withClientPath.isEmpty(), "Waechter findet keine Tabellen: Abfrage defekt");
        } finally {
            fixture.close();
        }
    }

    @Test
    void clientDeletionWaitsForConcurrentWrites() throws Exception {
        Fixture fixture = fixture();
        var client = fixture.repository.create("Race Client", "race-client", "actor");
        try (var executor = Executors.newFixedThreadPool(2);
                var insertConnection = fixture.pool.getConnection()) {
            insertConnection.setAutoCommit(false);
            try {
                try (var insert = insertConnection.prepareStatement(
                        "INSERT INTO category(check_schema_id,name,name_key,created_by,updated_by) "
                                + "SELECT id,'Race','race','actor','actor' FROM check_schema WHERE client_id=?")) {
                    insert.setLong(1, client.id());
                    assertEquals(1, insert.executeUpdate());
                }
                var deletion = executor.submit(() -> fixture.repository.deleteWithSchema(client.id()));
                assertTrue(awaitClientDeleteLockWait(fixture), "DELETE muss nachweislich auf den Client/Schema-Lock warten");
                insertConnection.commit();
                deletion.get(5, TimeUnit.SECONDS);
                assertFalse(clientExists(fixture, client.id()));
                assertEquals(0, countForClient(fixture, "category", client.id()));
            } finally {
                if (!insertConnection.getAutoCommit()) insertConnection.rollback();
            }
        } finally {
            fixture.close();
        }
    }

    private static DataSourcePort source(Fixture fixture) {
        return new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return fixture.pool; } };
    }

    private static boolean clientExists(Fixture fixture, long clientId) throws SQLException {
        return exists(fixture, "SELECT 1 FROM client WHERE id=?", clientId);
    }

    private static boolean schemaExists(Fixture fixture, long clientId) throws SQLException {
        return exists(fixture, "SELECT 1 FROM check_schema WHERE client_id=?", clientId);
    }

    private static boolean exists(Fixture fixture, String sql, long id) throws SQLException {
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, id);
            try (var row = statement.executeQuery()) { return row.next(); }
        }
    }

    private static void createClientRestrictTable(Fixture fixture, String table, long clientId) throws SQLException {
        try (var connection = fixture.pool.getConnection(); var statement = connection.createStatement()) {
            statement.execute("CREATE TABLE " + table + " (client_id bigint NOT NULL REFERENCES client(id) ON DELETE RESTRICT)");
        }
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO " + table + "(client_id) VALUES (?)")) {
            statement.setLong(1, clientId);
            statement.executeUpdate();
        }
    }

    private static void assertDeleteHelpersAreTenantScoped(Fixture fixture, long clientId, long foreignClientId,
            long foreignCategoryId) throws SQLException {
        try (var connection = fixture.pool.getConnection()) {
            connection.setAutoCommit(false);
            JdbcClientRepository.deleteClientCheckUnitExclusions(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientChecks(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientQualityElements(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientQualityElementTypes(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientReleaseQualityElements(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientReleaseQualityElementTypes(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientReleaseCheckElements(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientReleaseUnits(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientReleaseAssignments(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientReleaseCategories(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientReleaseCheckElementTypes(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientProfileReleaseRows(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientSchemaReleases(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientCheckElements(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientAssignments(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientUnits(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientCategories(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientCheckElementTypes(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClientProfiles(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteSchema(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcClientRepository.deleteClient(connection, clientId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcCategoryRepository.deleteAssignments(connection, clientId, foreignCategoryId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            JdbcCategoryRepository.deleteCategory(connection, clientId, foreignCategoryId);
            assertForeignTenantUnchanged(connection, foreignClientId);
            connection.rollback();
        }
    }

    private static void assertForeignTenantUnchanged(java.sql.Connection connection, long clientId) throws SQLException {
        assertEquals(1, countChecks(connection, clientId));
        assertEquals(1, countForClient(connection, "category", clientId));
        assertEquals(1, countForClient(connection, "check_element_type", clientId));
        assertEquals(1, countForClient(connection, "unit_under_test", clientId));
        assertEquals(1, countForClient(connection, "check_profile", clientId));
        assertEquals(1, countForClient(connection, "profile_release", clientId));
        assertEquals(1, countForClient(connection, "schema_release", clientId));
        assertEquals(1, countForClient(connection, "categorized_check_element_type", clientId));
        assertEquals(1, countForTenant(connection, "check_element", "unit_under_test", "unit_under_test_id", clientId));
        assertEquals(1, countForTenant(connection, "quality_element", "check_profile", "check_profile_id", clientId));
        assertEquals(1, countForTenant(connection, "quality_element_type", "check_profile", "check_profile_id", clientId));
        assertEquals(1, countForSchemaRelease(connection, "release_quality_element", clientId));
        assertEquals(1, countForProfileRelease(connection, "release_quality_element_type", clientId));
        assertEquals(1, countForSchemaRelease(connection, "release_check_element", clientId));
        assertEquals(1, countForSchemaRelease(connection, "release_unit_under_test", clientId));
        assertEquals(1, countForSchemaRelease(connection, "release_categorized_check_element_type", clientId));
        assertEquals(1, countForSchemaRelease(connection, "release_category", clientId));
        assertEquals(1, countForSchemaRelease(connection, "release_check_element_type", clientId));
    }

    private static int countChecks(java.sql.Connection connection, long clientId) throws SQLException {
        try (var statement = connection.prepareStatement("SELECT count(*) FROM check_record WHERE client_id=?")) {
            statement.setLong(1, clientId);
            try (var row = statement.executeQuery()) { row.next(); return row.getInt(1); }
        }
    }

    private static int countChecks(Fixture fixture, long clientId) throws SQLException {
        try (var connection = fixture.pool.getConnection()) { return countChecks(connection, clientId); }
    }

    private static int countUnitExclusionsForClient(Fixture fixture, long clientId) throws SQLException {
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(
                "SELECT count(*) FROM check_unit_exclusion e JOIN check_record cr ON cr.id=e.check_id WHERE cr.client_id=?")) {
            statement.setLong(1, clientId);
            try (var row = statement.executeQuery()) { row.next(); return row.getInt(1); }
        }
    }

    private static int countForTenant(java.sql.Connection connection, String table, String parent, String foreignKey,
            long clientId) throws SQLException {
        String sql = "SELECT count(*) FROM " + table + " t JOIN " + parent + " p ON p.id=t." + foreignKey
                + " JOIN check_schema s ON s.id=p.check_schema_id WHERE s.client_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var row = statement.executeQuery()) { row.next(); return row.getInt(1); }
        }
    }

    private static int countForSchemaRelease(java.sql.Connection connection, String table, long clientId) throws SQLException {
        String sql = "SELECT count(*) FROM " + table + " t JOIN schema_release r ON r.id=t.schema_release_id "
                + "JOIN check_schema s ON s.id=r.check_schema_id WHERE s.client_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var row = statement.executeQuery()) { row.next(); return row.getInt(1); }
        }
    }

    private static int countForProfileRelease(java.sql.Connection connection, String table, long clientId) throws SQLException {
        String sql = "SELECT count(*) FROM " + table + " t JOIN profile_release r ON r.id=t.profile_release_id "
                + "JOIN check_schema s ON s.id=r.check_schema_id WHERE s.client_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var row = statement.executeQuery()) { row.next(); return row.getInt(1); }
        }
    }

    private static int countForClient(java.sql.Connection connection, String table, long clientId) throws SQLException {
        String sql = "SELECT count(*) FROM " + table + " t JOIN check_schema s ON s.id=t.check_schema_id WHERE s.client_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var row = statement.executeQuery()) { row.next(); return row.getInt(1); }
        }
    }

    private static int countForClient(Fixture fixture, String table, long clientId) throws SQLException {
        String sql = "SELECT count(*) FROM " + table + " t JOIN check_schema s ON s.id=t.check_schema_id WHERE s.client_id=?";
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var row = statement.executeQuery()) { row.next(); return row.getInt(1); }
        }
    }

    private static int countForTenant(Fixture fixture, String table, String parent, String foreignKey, long clientId)
            throws SQLException {
        String sql = "SELECT count(*) FROM " + table + " t JOIN " + parent + " p ON p.id=t." + foreignKey
                + " JOIN check_schema s ON s.id=p.check_schema_id WHERE s.client_id=?";
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var row = statement.executeQuery()) { row.next(); return row.getInt(1); }
        }
    }

    private static int countForSchemaRelease(Fixture fixture, String table, long clientId) throws SQLException {
        String sql = "SELECT count(*) FROM " + table + " t JOIN schema_release r ON r.id=t.schema_release_id "
                + "JOIN check_schema s ON s.id=r.check_schema_id WHERE s.client_id=?";
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var row = statement.executeQuery()) { row.next(); return row.getInt(1); }
        }
    }

    private static int countForClient(Fixture fixture, String table, String parent, String foreignKey, String schemaColumn,
            long clientId) throws SQLException {
        String sql = "SELECT count(*) FROM " + table + " t JOIN " + parent + " p ON p.id=t." + foreignKey
                + " JOIN check_schema s ON s.id=t." + schemaColumn + " WHERE s.client_id=?";
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var row = statement.executeQuery()) { row.next(); return row.getInt(1); }
        }
    }

    private static void dropClientRestrictTable(Fixture fixture, String table) throws SQLException {
        try (var connection = fixture.pool.getConnection(); var statement = connection.createStatement()) {
            statement.execute("DROP TABLE IF EXISTS " + table);
        }
    }

    private static void insertAssignmentLog(Fixture fixture, long clientId) throws SQLException {
        try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(
                "INSERT INTO assignment_log(actor_username,client_id,client_name,target_username,role,action,outcome) "
                        + "VALUES('actor',?,'Delete Client','target','MANAGER','ASSIGN','SUCCESS')")) {
            statement.setLong(1, clientId);
            statement.executeUpdate();
        }
    }

    private static boolean awaitClientDeleteLockWait(Fixture fixture) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (System.nanoTime() < deadline) {
            try (var connection = fixture.pool.getConnection(); var statement = connection.prepareStatement(
                    "SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' "
                            + "AND query LIKE '%FOR UPDATE OF c, s%'")) {
                try (var row = statement.executeQuery()) { if (row.next()) return true; }
            }
            Thread.sleep(20);
        }
        return false;
    }

    private static AuditStamps auditStamps(TestDatabase database, long clientId) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement(
                        "SELECT created_at, updated_by, updated_at FROM client WHERE id = ?")) {
            statement.setLong(1, clientId);
            try (var row = statement.executeQuery()) {
                assertTrue(row.next());
                return new AuditStamps(row.getTimestamp("created_at"), row.getString("updated_by"),
                        row.getTimestamp("updated_at"));
            }
        }
    }

    private static void tryCreate(ClientRepositoryPort repository, AtomicInteger created, AtomicInteger conflicts) {
        try {
            repository.create("Acme", "acme", "security_admin");
            created.incrementAndGet();
        } catch (ClientAlreadyExistsException duplicate) {
            conflicts.incrementAndGet();
        }
    }

    private static void tryRename(ClientRepositoryPort repository, long id, String name, String key, CountDownLatch start,
            AtomicInteger renamed, AtomicInteger conflicts, java.util.List<Long> versions) {
        try {
            start.await();
            versions.add(repository.rename(id, name, key, "security_admin", 0).version());
            renamed.incrementAndGet();
        } catch (de.oopexpert.checkit.domain.shared.VersionConflictException conflict) {
            conflicts.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(interrupted);
        }
    }

    private static void tryCollisionRename(ClientRepositoryPort repository, long id, CountDownLatch start,
            AtomicInteger renamed, AtomicInteger conflicts) {
        try {
            start.await();
            repository.rename(id, "Shared", "shared", "security_admin", 0);
            renamed.incrementAndGet();
        } catch (ClientAlreadyExistsException conflict) {
            conflicts.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(interrupted);
        }
    }

    private static void tryVersionedRename(ClientRepositoryPort repository, long id, String name, CountDownLatch start,
            AtomicInteger renamed, AtomicInteger conflicts) {
        try {
            start.await();
            repository.rename(id, name, name.toLowerCase(), "security_admin", 0);
            renamed.incrementAndGet();
        } catch (VersionConflictException conflict) {
            conflicts.incrementAndGet();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(interrupted);
        }
    }

    private static Fixture fixture() {
        TestDatabase database = SharedPostgres.newDatabase();
        var config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl());
        config.setUsername(database.user());
        config.setPassword(database.password());
        config.setMaximumPoolSize(4);
        var pool = new com.zaxxer.hikari.HikariDataSource(config);
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").load().migrate();
        var port = new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return pool; } };
        return new Fixture(database, pool, new JdbcClientRepository(port));
    }

    private static int count(TestDatabase database, String table) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.createStatement(); var row = statement.executeQuery("SELECT count(*) FROM " + table)) {
            row.next();
            return row.getInt(1);
        }
    }

    private static boolean stampsExist(TestDatabase database) throws SQLException {
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.createStatement();
                var row = statement.executeQuery("SELECT created_by, updated_by, created_at, updated_at, version FROM client")) {
            return row.next() && row.getString(1).equals("security_admin") && row.getString(2).equals("security_admin")
                    && row.getTimestamp(3) != null && row.getTimestamp(4) != null && row.getLong(5) == 0;
        }
    }

    private record Fixture(TestDatabase database, com.zaxxer.hikari.HikariDataSource pool, ClientRepositoryPort repository)
            implements AutoCloseable {
        @Override public void close() { pool.close(); }
    }

    private record AuditStamps(java.sql.Timestamp createdAt, String updatedBy, java.sql.Timestamp updatedAt) { }
}
