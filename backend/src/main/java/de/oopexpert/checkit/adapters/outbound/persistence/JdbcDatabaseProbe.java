package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.DatabaseProbePort;
import com.zaxxer.hikari.HikariDataSource;
import de.oopexpert.checkit.domain.DatabaseState;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.Connection;
import java.sql.SQLException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Produktionsadapter des Ports {@link DatabaseProbePort}: holt eine Verbindung aus dem Pool (hoechstens 2 s) und prueft sie
 * (hoechstens 1 s). Jeder Fehler ergibt {@code UNREACHABLE}; geloggt werden nur Fehlerklasse und SQLState.
 */
@Injectable(profiles = "prod")
public class JdbcDatabaseProbe extends DatabaseProbePort {

    private static final Logger LOG = LoggerFactory.getLogger(JdbcDatabaseProbe.class);
    static final int VALIDATION_TIMEOUT_SECONDS = 1;

    private final HikariDatabaseAccess databaseAccess;

    public JdbcDatabaseProbe(HikariDatabaseAccess databaseAccess) {
        super();
        this.databaseAccess = databaseAccess;
    }

    @Override
    public DatabaseState check() {
        HikariDataSource pool = databaseAccess.pool();
        try (Connection connection = pool.getConnection()) {
            if (connection.isValid(VALIDATION_TIMEOUT_SECONDS)) {
                return DatabaseState.UP;
            }
            pool.evictConnection(connection);
            LOG.warn("Datenbankpruefung fehlgeschlagen: Verbindung ungueltig");
            return DatabaseState.UNREACHABLE;
        } catch (SQLException e) {
            LOG.warn("Datenbankpruefung fehlgeschlagen: {} SQLState={}", e.getClass().getSimpleName(), e.getSQLState());
            return DatabaseState.UNREACHABLE;
        }
    }
}
