package de.oopexpert.checkit.adapters.outbound.persistence;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.checkit.adapters.shared.StartupException;
import de.oopexpert.oopdi.annotation.Injectable;
import de.oopexpert.oopdi.annotation.PostConstruct;
import de.oopexpert.oopdi.annotation.PreDestroy;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.Duration;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Huellklasse um den (nicht verwalteten) Verbindungspool (Konvention K7). Der Pool wird ohne Verbindungsversuch gebaut;
 * die Datenbank darf beim Start fehlen und spaeter erscheinen.
 */
@Injectable(profiles = "prod")
public class HikariDatabaseAccess extends DataSourcePort {

    private static final Logger LOG = LoggerFactory.getLogger(HikariDatabaseAccess.class);

    static final int MAX_POOL_SIZE = 10;
    static final long CONNECTION_TIMEOUT_MILLIS = 2000;
    static final Duration RETRY_INTERVAL = Duration.ofSeconds(2);
    static final int VALIDATION_TIMEOUT_SECONDS = 1;

    private final Settings settings;
    private HikariDataSource dataSource;

    public HikariDatabaseAccess(Settings settings) {
        this.settings = settings;
    }

    @PostConstruct
    void openPool() {
        settings.requireAll();
        HikariConfig config = new HikariConfig();
        config.setPoolName("checkit");
        config.setJdbcUrl(settings.require(Settings.DB_URL));
        config.setUsername(settings.require(Settings.DB_USER));
        config.setPassword(settings.require(Settings.DB_PASSWORD));
        config.setMaximumPoolSize(MAX_POOL_SIZE);
        config.setMinimumIdle(0);
        config.setConnectionTimeout(CONNECTION_TIMEOUT_MILLIS);
        config.setInitializationFailTimeout(-1);
        config.addDataSourceProperty("connectTimeout", "2");
        config.addDataSourceProperty("socketTimeout", "30");
        config.addDataSourceProperty("ApplicationName", "checkit-backend");
        dataSource = new HikariDataSource(config);
    }

    @PreDestroy
    void closePool() {
        if (dataSource != null) {
            dataSource.close();
        }
    }

    public DataSource dataSource() {
        return dataSource;
    }

    public void evict(Connection connection) throws SQLException {
        dataSource.evictConnection(connection);
    }

    public void invalidateConnections() {
        dataSource.getHikariPoolMXBean().softEvictConnections();
    }

    /** Der konkrete Pool (nur innerhalb des Adapters), z. B. um tote Verbindungen auszusondern. */
    HikariDataSource pool() {
        return dataSource;
    }

    /**
     * Wartet, bis die Datenbank antwortet: alle 2 Sekunden ein Versuch (gemessen ab Versuchsbeginn), je Versuch eine Logzeile (nur Fehlerklasse und
     * SQLState). Nach Ablauf der Wartezeit {@link DatabaseNotReadyException}.
     */
    public void awaitReady(Duration timeout) {
        long deadline = System.nanoTime() + timeout.toNanos();
        int attempt = 0;
        while (true) {
            long attemptStartedAt = System.nanoTime();
            attempt++;
            if (isReachable(attempt)) {
                LOG.info("Datenbank erreichbar (Versuch {})", attempt);
                return;
            }
            long now = System.nanoTime();
            long remainingNanos = deadline - now;
            if (remainingNanos <= 0) {
                throw new DatabaseNotReadyException(
                        "Datenbank nach " + timeout.toSeconds() + " s nicht erreichbar (" + attempt + " Versuche)");
            }
            long untilNextAttempt = RETRY_INTERVAL.toNanos() - (now - attemptStartedAt);
            sleep(Math.min(Math.max(untilNextAttempt, 0), remainingNanos));
        }
    }

    private boolean isReachable(int attempt) {
        try (Connection connection = dataSource.getConnection()) {
            if (connection.isValid(VALIDATION_TIMEOUT_SECONDS)) {
                return true;
            }
            dataSource.evictConnection(connection);
            LOG.warn("Datenbank noch nicht bereit (Versuch {}): Verbindung ungueltig; naechster Versuch in {} s",
                    attempt, RETRY_INTERVAL.toSeconds());
            return false;
        } catch (SQLException e) {
            LOG.warn("Datenbank noch nicht erreichbar (Versuch {}): {} SQLState={}; naechster Versuch in {} s",
                    attempt, e.getClass().getSimpleName(), e.getSQLState(), RETRY_INTERVAL.toSeconds());
            return false;
        }
    }

    private static void sleep(long nanos) {
        try {
            Thread.sleep(Duration.ofNanos(nanos));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new StartupException("Warten auf die Datenbank wurde unterbrochen");
        }
    }
}
