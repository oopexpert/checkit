package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.RecentChangesPort;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.RecentChange;
import de.oopexpert.checkit.domain.schema.UnitUnderTestName;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** PostgreSQL prueft Mandantenfilter, die gemeinsame Mehrtabellen-Sortierung und das LIMIT der produktiven UNION-Abfrage. */
@Tag("integration")
class RecentChangesRepositoryIT {
    private static TestDatabase database;
    private static com.zaxxer.hikari.HikariDataSource pool;
    private static JdbcCategoryRepository categories;
    private static JdbcCheckElementTypeRepository types;
    private static JdbcUnitUnderTestRepository units;
    private static JdbcRecentChangesRepository recentChanges;

    @BeforeAll static void startDatabase() {
        database = SharedPostgres.newDatabase();
        var config = new com.zaxxer.hikari.HikariConfig();
        config.setJdbcUrl(database.jdbcUrl()); config.setUsername(database.user()); config.setPassword(database.password());
        config.setMaximumPoolSize(4);
        pool = new com.zaxxer.hikari.HikariDataSource(config);
        Flyway.configure().dataSource(pool).locations("classpath:db/migration").load().migrate();
        DataSourcePort source = new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return pool; } };
        categories = new JdbcCategoryRepository(source);
        types = new JdbcCheckElementTypeRepository(source);
        units = new JdbcUnitUnderTestRepository(source);
        recentChanges = new JdbcRecentChangesRepository(source);
    }

    @AfterAll static void closeDatabase() { if (pool != null) pool.close(); }

    @Test
    void ordersAllThreeTablesWithCreationTieBreakAndDatabaseLimit() throws SQLException {
        long client = client("order");
        var category = categories.create(client, CategoryName.from("Category"), "recent_actor");
        var type = types.create(client, CheckElementTypeName.from("Type"), null, "recent_actor");
        var unit = units.create(client, category.id(), UnitUnderTestName.from("Unit"), "recent_actor");
        var secondCategory = categories.create(client, CategoryName.from("Category two"), "recent_actor");
        var thirdCategory = categories.create(client, CategoryName.from("Category three"), "recent_actor");
        var secondType = types.create(client, CheckElementTypeName.from("Type two"), null, "recent_actor");
        setStamps("category", category.id(), "2026-12-08T10:00:00Z", "2026-12-01T10:00:00Z");
        setStamps("check_element_type", type.id(), "2026-12-08T10:00:00Z", "2026-12-01T10:00:01Z");
        setStamps("unit_under_test", unit.id(), "2026-12-08T10:00:00Z", "2026-12-01T10:00:02Z");
        setStamps("category", secondCategory.id(), "2026-12-08T11:00:00Z", "2026-12-01T10:00:00Z");
        setStamps("category", thirdCategory.id(), "2026-12-08T10:00:00Z", "2026-12-01T10:00:03Z");
        setStamps("check_element_type", secondType.id(), "2026-12-08T12:00:00Z", "2026-12-01T10:00:00Z");

        var rows = recentChanges.findLatest(List.of(client));

        assertEquals(5, rows.size());
        assertEquals(List.of("Type two", "Category two", "Category three", "Unit", "Type"),
                rows.stream().map(RecentChange::name).toList());
    }

    @Test
    void filtersEveryKindBySuppliedManagerClientIds() {
        long included = client("included");
        long excluded = client("excluded");
        var inCategory = categories.create(included, CategoryName.from("Included category"), "recent_actor");
        var inType = types.create(included, CheckElementTypeName.from("Included type"), null, "recent_actor");
        var inUnit = units.create(included, inCategory.id(), UnitUnderTestName.from("Included unit"), "recent_actor");
        var outCategory = categories.create(excluded, CategoryName.from("Excluded category"), "recent_actor");
        var outType = types.create(excluded, CheckElementTypeName.from("Excluded type"), null, "recent_actor");
        var outUnit = units.create(excluded, outCategory.id(), UnitUnderTestName.from("Excluded unit"), "recent_actor");

        var onlyIncluded = recentChanges.findLatest(List.of(included));
        var onlyExcluded = recentChanges.findLatest(List.of(excluded));

        assertEquals(3, onlyIncluded.size());
        assertTrue(onlyIncluded.stream().allMatch(row -> row.clientId() == included));
        assertEquals(List.of("Included category", "Included type", "Included unit"),
                onlyIncluded.stream().map(RecentChange::name).sorted().toList());
        assertEquals(3, onlyExcluded.size());
        assertTrue(onlyExcluded.stream().allMatch(row -> row.clientId() == excluded));
        assertEquals(List.of("Excluded category", "Excluded type", "Excluded unit"),
                onlyExcluded.stream().map(RecentChange::name).sorted().toList());
        assertTrue(List.of(outCategory.id(), outType.id(), outUnit.id()).stream().allMatch(id -> id > 0));
    }

    @Test
    void deletingAnObjectRemovesItAndFillsTheNextResult() {
        long client = client("delete");
        categories.create(client, CategoryName.from("Keep one"), "recent_actor");
        var deleted = categories.create(client, CategoryName.from("Delete me"), "recent_actor");
        categories.create(client, CategoryName.from("Keep next"), "recent_actor");

        assertEquals(3, recentChanges.findLatest(List.of(client)).size());
        categories.deleteWithAssignments(client, deleted.id());
        var afterDelete = recentChanges.findLatest(List.of(client));

        assertEquals(2, afterDelete.size());
        assertFalse(afterDelete.stream().anyMatch(row -> row.name().equals("Delete me")));
        assertTrue(afterDelete.stream().anyMatch(row -> row.name().equals("Keep next")));
    }

    private static long client(String suffix) {
        String name = "recent-" + suffix + "-" + UUID.randomUUID();
        return new JdbcClientRepository(source()).create(name, ClientName.lookupKey(name), "recent_actor").id();
    }

    private static DataSourcePort source() {
        return new DataSourcePort() { @Override public javax.sql.DataSource dataSource() { return pool; } };
    }

    private static void setStamps(String table, long id, String updated, String created) throws SQLException {
        String sql = "UPDATE " + table + " SET updated_at = ?, created_at = ? WHERE id = ?";
        try (var connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                var statement = connection.prepareStatement(sql)) {
            statement.setObject(1, java.time.OffsetDateTime.ofInstant(Instant.parse(updated), java.time.ZoneOffset.UTC));
            statement.setObject(2, java.time.OffsetDateTime.ofInstant(Instant.parse(created), java.time.ZoneOffset.UTC));
            statement.setLong(3, id);
            statement.executeUpdate();
        }
    }

}
