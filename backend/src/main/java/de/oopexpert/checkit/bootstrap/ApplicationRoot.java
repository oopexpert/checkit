package de.oopexpert.checkit.bootstrap;

import de.oopexpert.checkit.adapters.inbound.http.HttpServer;
import de.oopexpert.checkit.adapters.outbound.persistence.FlywayMigrations;
import de.oopexpert.checkit.adapters.outbound.persistence.HikariDatabaseAccess;
import de.oopexpert.checkit.adapters.outbound.security.LibrarySecurity;
import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.oopdi.annotation.Injectable;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Composition Root (Konvention K4) und Startsequenz. Jeder Schritt bricht bei einem Fehler ab; HTTP hoert erst nach
 * erfolgreicher Migration (kein halb migrierter Zustand, kein falscher "ok"-Status).
 */
@Injectable
public class ApplicationRoot {

    private static final Logger LOG = LoggerFactory.getLogger(ApplicationRoot.class);

    private final Settings settings;
    private final HikariDatabaseAccess databaseAccess;
    private final FlywayMigrations migrations;
    private final LibrarySecurity security;
    private final HttpServer httpServer;

    public ApplicationRoot(Settings settings, HikariDatabaseAccess databaseAccess, FlywayMigrations migrations,
            LibrarySecurity security, HttpServer httpServer) {
        this.settings = settings;
        this.databaseAccess = databaseAccess;
        this.migrations = migrations;
        this.security = security;
        this.httpServer = httpServer;
    }

    public void start() {
        settings.requireAll();
        databaseAccess.awaitReady(Duration.ofSeconds(settings.dbStartupTimeoutSeconds()));
        migrations.migrate();
        security.initialize();
        httpServer.start();
        LOG.info("Backend bereit");
    }

    public void stop() {
        httpServer.stop();
    }

    /** Tatsaechlicher HTTP-Port nach {@link #start()}. */
    public int httpPort() {
        return httpServer.port();
    }
}
