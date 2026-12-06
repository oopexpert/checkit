package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.adapters.shared.StartupException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.flywaydb.core.api.output.MigrateResult;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Spielt die versionierten Migrationen aus {@code db/migration} ein. Flyway verwaltet alles ausser den
 * {@code sec_*}-Tabellen der Sicherheitsbibliothek und laeuft immer vor ihr (Architektur 3.5).
 */
@Injectable(profiles = "prod")
public class FlywayMigrations {

    private static final Logger LOG = LoggerFactory.getLogger(FlywayMigrations.class);

    static final String LOCATION = "classpath:db/migration";

    private final HikariDatabaseAccess databaseAccess;

    public FlywayMigrations(HikariDatabaseAccess databaseAccess) {
        this.databaseAccess = databaseAccess;
    }

    /** Fuehrt ausstehende Migrationen aus und liefert deren Anzahl. */
    public int migrate() {
        try {
            MigrateResult result = Flyway.configure()
                    .dataSource(databaseAccess.dataSource())
                    .locations(LOCATION)
                    .validateOnMigrate(true)
                    .cleanDisabled(true)
                    .load()
                    .migrate();
            LOG.info("Datenbankmigration abgeschlossen: {} Migration(en) angewandt, Schemaversion {}",
                    result.migrationsExecuted, result.targetSchemaVersion);
            return result.migrationsExecuted;
        } catch (FlywayException e) {
            LOG.error("Datenbankmigration fehlgeschlagen: {} {}", e.getClass().getSimpleName(), sqlStateOf(e));
            throw new StartupException("Datenbankmigration fehlgeschlagen (" + e.getClass().getSimpleName() + ")");
        }
    }

    private static String sqlStateOf(Throwable error) {
        for (Throwable cause = error; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql) {
                return "SQLState=" + sql.getSQLState();
            }
        }
        return "";
    }
}
