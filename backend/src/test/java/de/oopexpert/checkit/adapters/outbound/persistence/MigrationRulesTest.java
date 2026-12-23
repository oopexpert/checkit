package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/** AC6 (Dateisystem): das Anwendungsschema beruehrt nie die Tabellen der Sicherheitsbibliothek (Architektur 3.5, ADR-05). */
class MigrationRulesTest {

    private static final Path MIGRATIONS = Path.of("src", "main", "resources", "db", "migration");
    private static final Pattern FILE_NAME = Pattern.compile("V\\d+__[a-z0-9_]+\\.sql");
    private static final Pattern CONSTRAINT_NAME = Pattern.compile("CONSTRAINT\\s+([a-z0-9_]+)", Pattern.CASE_INSENSITIVE);
    private static final List<String> FORBIDDEN_PREFIXES = List.of("sec_", "security_", "flyway_");

    @Test
    void firstMigrationExistsAndFollowsNamingConvention() throws IOException {
        List<String> names = migrationFileNames();

        assertTrue(names.contains("V1__app_metadata.sql"), names.toString());
        names.forEach(name -> assertTrue(FILE_NAME.matcher(name).matches(), "Dateiname: " + name));
    }

    @Test
    void noMigrationMentionsLibraryOrFlywayTables() throws IOException {
        for (Path file : migrationFiles()) {
            String sql = Files.readString(file).toLowerCase(Locale.ROOT);
            for (String prefix : FORBIDDEN_PREFIXES) {
                assertFalse(sql.contains(prefix), file.getFileName() + " enthaelt '" + prefix + "'");
            }
        }
    }

    @Test
    void migrationNumbersAreUnique() throws IOException {
        List<String> versions = migrationFileNames().stream().map(name -> name.substring(0, name.indexOf("__"))).toList();

        assertEquals(versions.size(), versions.stream().distinct().count());
        assertEquals(List.of("V1__app_metadata.sql", "V2__authority_ref.sql", "V4__client.sql",
                "V5__assignment_log.sql", "V6__category.sql", "V7__check_element_type.sql", "V8__unit_under_test.sql",
                "V9__categorized_check_element_type.sql", "V10__check_element.sql", "V11__check_profile.sql",
                "V12__quality_element_type.sql", "V13__quality_element.sql", "V14__check_element_max_value_decimal.sql",
                "V15__schema_release.sql", "V16__profile_release.sql", "V17__check_element_default_quantity.sql",
                "V18__check_record.sql", "V19__check_item_rating.sql", "V20__check_rating_reason.sql",
                "V21__check_item_reason_exclusive.sql", "V22__check_unit_exclusion.sql",
                "V23__positive_check_item_quantity.sql", "V24__assignment_log_role_associate.sql",
                "V25__check_rating_comment.sql", "V26__assignment_level.sql", "V27__check_element_auto_created.sql"),
                migrationFileNames());
        String rename = Files.readString(MIGRATIONS.resolve("V17__check_element_default_quantity.sql")).toLowerCase(Locale.ROOT);
        assertEquals(2, Pattern.compile("rename column max_value to default_quantity").matcher(rename).results().count());
        assertTrue(rename.contains("alter table check_element rename constraint ck_check_element_max_value to ck_check_element_default_quantity"));
        assertFalse(rename.contains("update "));
        assertFalse(rename.contains("insert "));
        assertFalse(rename.contains("delete "));
        assertFalse(rename.contains("create table"));
        assertFalse(rename.contains("drop table"));
    }

    @Test
    void releaseMigrationsOnlyCreateTablesAndIndexesWithNamedConstraints() throws IOException {
        for (String name : List.of("V15__schema_release.sql", "V16__profile_release.sql", "V18__check_record.sql", "V19__check_item_rating.sql")) {
            String sql = Files.readString(MIGRATIONS.resolve(name)).toLowerCase(Locale.ROOT);
            assertFalse(sql.contains("alter table"), name);
            assertFalse(sql.contains("update "), name);
            assertTrue(Pattern.compile("(?m)^create table [a-z0-9_]+ \\(").matcher(sql).find(), name);
            assertTrue(Pattern.compile("(?m)^create index ix_[a-z0-9_]+ on [a-z0-9_]+ \\(").matcher(sql).find(), name);
            var constraints = CONSTRAINT_NAME.matcher(sql);
            int constraintCount = 0;
            while (constraints.find()) {
                constraintCount++;
                assertTrue(constraints.group(1).matches("(?:pk|uq|fk|ck)_[a-z0-9_]+"),
                        name + " Constraint: " + constraints.group(1));
            }
            assertTrue(constraintCount > 0, name + " enthaelt keine benannten Constraints");
            assertIndexesEveryForeignKeyColumn(sql, name);
        }
        String check = Files.readString(MIGRATIONS.resolve("V18__check_record.sql")).toLowerCase(Locale.ROOT);
        assertTrue(check.contains("create table check_record"));
        assertFalse(check.contains("create table check_item"));
        assertFalse(check.contains("create table check_rating"));
        assertFalse(check.contains("references check_schema"), "Keine zusaetzliche direkte Check-Schema-Referenz");
        assertTrue(check.contains("references client (id) on delete restrict"));
        assertTrue(check.contains("references profile_release (id, schema_release_id) on delete restrict"));
        assertTrue(check.contains("unique (public_id)"));
        assertTrue(check.contains("check ((state = 'completed') = (completed_at is not null))"));
        assertIndexesEveryForeignKeyColumn(check, "V18__check_record.sql");
        String entries = Files.readString(MIGRATIONS.resolve("V19__check_item_rating.sql")).toLowerCase(Locale.ROOT);
        assertTrue(entries.contains("create table check_item"));
        assertTrue(entries.contains("create table check_rating"));
        assertTrue(entries.contains("foreign key (check_id, profile_release_id, schema_release_id)"));
        assertTrue(entries.contains("references check_item (check_id, unit_id, categorized_check_element_type_id)"));
        assertTrue(entries.contains("quantity numeric"));
        assertTrue(entries.contains("value numeric not null"));
        assertTrue(entries.contains("reason varchar(500)"));
        assertIndexesEveryForeignKeyColumn(entries, "V19__check_item_rating.sql");
        String ratingReason = Files.readString(MIGRATIONS.resolve("V20__check_rating_reason.sql")).toLowerCase(Locale.ROOT);
        assertTrue(ratingReason.contains("alter table check_rating alter column value drop not null"));
        assertTrue(ratingReason.contains("add column reason varchar(500)"));
        assertTrue(ratingReason.contains("ck_check_rating_state check ((value is null) <> (reason is null))"));
        assertTrue(ratingReason.contains("ck_check_rating_reason check (reason is null or length(btrim(reason)) between 1 and 500)"));
        String itemReason = Files.readString(MIGRATIONS.resolve("V21__check_item_reason_exclusive.sql")).toLowerCase(Locale.ROOT);
        assertTrue(itemReason.indexOf("delete from check_rating") < itemReason.indexOf("update check_item"));
        assertTrue(itemReason.indexOf("update check_item") < itemReason.indexOf("alter table check_item"));
        assertTrue(itemReason.contains("and i.reason is not null"));
        assertTrue(itemReason.contains("set quantity = null\nwhere reason is not null"));
        assertTrue(itemReason.contains("check (reason is null or quantity is null)"));
        String unitExclusion = Files.readString(MIGRATIONS.resolve("V22__check_unit_exclusion.sql")).toLowerCase(Locale.ROOT);
        assertTrue(unitExclusion.contains("create table check_unit_exclusion"));
        assertTrue(unitExclusion.contains("primary key (check_id, unit_id)"));
        assertTrue(unitExclusion.contains("foreign key (check_id, profile_release_id, schema_release_id)"));
        assertTrue(unitExclusion.contains("foreign key (unit_id, schema_release_id)"));
        assertTrue(unitExclusion.contains("on delete restrict"));
        assertTrue(unitExclusion.contains("check (length(btrim(reason)) between 1 and 500)"));
        assertIndexesEveryForeignKeyColumn(unitExclusion, "V22__check_unit_exclusion.sql");
        String positiveQuantity = Files.readString(MIGRATIONS.resolve("V23__positive_check_item_quantity.sql")).toLowerCase(Locale.ROOT);
        assertTrue(positiveQuantity.indexOf("delete from check_rating") < positiveQuantity.indexOf("update check_item"));
        assertTrue(positiveQuantity.contains("set reason = coalesce(reason, 'menge 0'), quantity = null"));
        assertTrue(positiveQuantity.contains("where quantity = 0"));
        assertTrue(positiveQuantity.contains("quantity > 0"));
        String associateRole = Files.readString(MIGRATIONS.resolve("V24__assignment_log_role_associate.sql"))
                .toLowerCase(Locale.ROOT);
        assertTrue(associateRole.contains("alter table assignment_log drop constraint ck_assignment_log_role"));
        assertTrue(associateRole.contains("add constraint ck_assignment_log_role"));
        assertTrue(associateRole.contains("'manager', 'inspector', 'associate'"));
        assertFalse(associateRole.contains("update "));
        String ratingComment = Files.readString(MIGRATIONS.resolve("V25__check_rating_comment.sql")).toLowerCase(Locale.ROOT);
        assertTrue(ratingComment.contains("rename column reason to comment"));
        assertTrue(ratingComment.contains("add column not_rated boolean not null default false"));
        assertTrue(ratingComment.indexOf("update check_rating set not_rated = true where value is null")
                > ratingComment.indexOf("add column not_rated"));
        assertTrue(ratingComment.indexOf("alter column not_rated drop default")
                > ratingComment.indexOf("update check_rating"), "Bestand wird vor dem Entfernen des Standardwerts uebernommen");
        assertTrue(ratingComment.contains("not not_rated and (value is not null or comment is not null)"));
        assertTrue(ratingComment.contains("not_rated and value is null and comment is not null"));
        assertFalse(ratingComment.contains("delete "));
        String assignmentLevel = Files.readString(MIGRATIONS.resolve("V26__assignment_level.sql")).toLowerCase(Locale.ROOT)
                .replaceAll("\\s+", " ");
        assertTrue(assignmentLevel.contains("alter table categorized_check_element_type add column level smallint not null default 5,"));
        assertTrue(assignmentLevel.contains("add constraint ck_cct_level check (level between 1 and 10);"));
        assertTrue(assignmentLevel.contains("alter table release_categorized_check_element_type add column level smallint not null default 5,"));
        assertTrue(assignmentLevel.contains("add constraint ck_release_cct_level check (level between 1 and 10);"));
        assertFalse(assignmentLevel.contains("drop default"), "Standardwert 5 bleibt dauerhaft");
        assertFalse(assignmentLevel.contains("update "));
        assertFalse(assignmentLevel.contains("delete "));
        String autoCreated = Files.readString(MIGRATIONS.resolve("V27__check_element_auto_created.sql")).toLowerCase(Locale.ROOT)
                .replaceAll("\\s+", " ");
        assertTrue(autoCreated.contains("alter table check_element add column auto_created boolean not null default false;"));
        assertFalse(autoCreated.contains("drop default"), "Bestand und manuell angelegte Zeilen bleiben false");
        assertFalse(autoCreated.contains("update "));
        assertFalse(autoCreated.contains("delete "));
    }

    private static void assertIndexesEveryForeignKeyColumn(String sql, String name) {
        var tables = Pattern.compile("(?s)create table ([a-z0-9_]+) \\((.*?)\\n\\);").matcher(sql);
        while (tables.find()) {
            String table = tables.group(1);
            var foreignKeys = Pattern.compile("foreign key \\(([^)]+)\\)").matcher(tables.group(2));
            while (foreignKeys.find()) {
                for (String column : foreignKeys.group(1).split(",")) {
                    String index = "(?s)create index ix_[a-z0-9_]+ on " + table + " \\(\\s*"
                            + Pattern.quote(column.trim()) + "(?:\\s*,|\\s*\\))";
                    assertTrue(Pattern.compile(index).matcher(sql).find(),
                            name + " FK-Spalte ohne Index: " + table + "." + column.trim());
                }
            }
        }
    }

    private static List<String> migrationFileNames() throws IOException {
        return migrationFiles().stream().map(path -> path.getFileName().toString()).toList();
    }

    private static List<Path> migrationFiles() throws IOException {
        try (Stream<Path> files = Files.list(MIGRATIONS)) {
            return files.filter(path -> path.toString().endsWith(".sql"))
                    .sorted(Comparator.comparingInt(MigrationRulesTest::version)).toList();
        }
    }

    private static int version(Path migration) {
        String name = migration.getFileName().toString();
        return Integer.parseInt(name.substring(1, name.indexOf("__")));
    }
}
