package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.DatabaseProbePort;
import com.zaxxer.hikari.HikariDataSource;
import de.oopexpert.checkit.domain.system.DatabaseState;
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
    private static final int MAX_VALIDATION_ATTEMPTS = 2;

    private final HikariDatabaseAccess databaseAccess;

    public JdbcDatabaseProbe(HikariDatabaseAccess databaseAccess) {
        super();
        this.databaseAccess = databaseAccess;
    }

    @Override
    public DatabaseState check() {
        HikariDataSource pool = databaseAccess.pool();
        for (int attempt = 1; attempt <= MAX_VALIDATION_ATTEMPTS; attempt++) {
            Connection connection;
            try {
                connection = pool.getConnection();
            } catch (SQLException e) {
                logFailure(e);
                return DatabaseState.UNREACHABLE;
            }

            try (connection) {
                if (connection.isValid(VALIDATION_TIMEOUT_SECONDS)) {
                    return DatabaseState.UP;
                }
                pool.evictConnection(connection);
                LOG.warn("Datenbankpruefung fehlgeschlagen: Verbindung ungueltig");
            } catch (SQLException e) {
                pool.evictConnection(connection);
                logFailure(e);
            }
        }
        return DatabaseState.UNREACHABLE;
    }

    private static void logFailure(SQLException e) {
        LOG.warn("Datenbankpruefung fehlgeschlagen: {} SQLState={}", e.getClass().getSimpleName(), e.getSQLState());
    }
}
