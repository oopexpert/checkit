package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.checkit.domain.system.DatabaseState;
import de.oopexpert.checkit.support.LogCapture;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestDatabase;
import java.io.IOException;
import java.net.ServerSocket;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** AC2/AC4 auf Adapterebene: die Datenbankpruefung liefert innerhalb der Zeitgrenze {@code UNREACHABLE} und gibt nichts preis. */
@Tag("integration")
class JdbcDatabaseProbeIT {

    private static final List<String> KEYS = List.of(Settings.DB_URL, Settings.DB_USER, Settings.DB_PASSWORD, Settings.SECURITY_ADMIN_PASSWORD);
    private static final Duration LIMIT = Duration.ofMillis(3500);

    private HikariDatabaseAccess access;

    @AfterEach
    void cleanUp() {
        if (access != null) {
            access.closePool();
        }
        KEYS.forEach(System::clearProperty);
    }

    @Test
    void reachesRunningDatabase() {
        TestDatabase database = SharedPostgres.newDatabase();

        JdbcDatabaseProbe probe = probeFor(database.jdbcUrl(), database.user(), database.password());

        assertEquals(DatabaseState.UP, probe.check());
    }

    @Test
    void closedPortYieldsUnreachableWithinTheTimeLimit() throws IOException {
        int closedPort;
        try (ServerSocket socket = new ServerSocket(0)) {
            closedPort = socket.getLocalPort();
        }
        JdbcDatabaseProbe probe = probeFor("jdbc:postgresql://127.0.0.1:" + closedPort + "/checkit", "u", "p");

        long startedAt = System.nanoTime();
        DatabaseState state = probe.check();
        Duration elapsed = Duration.ofNanos(System.nanoTime() - startedAt);

        assertEquals(DatabaseState.UNREACHABLE, state);
        assertTrue(elapsed.compareTo(LIMIT) < 0, "Dauer: " + elapsed);
    }

    @Test
    void wrongPasswordYieldsUnreachableAndLogsNoSecrets() {
        TestDatabase database = SharedPostgres.newDatabase();
        String wrongPassword = "falsches-geheimes-passwort-0815";

        try (LogCapture log = new LogCapture()) {
            JdbcDatabaseProbe probe = probeFor(database.jdbcUrl(), database.user(), wrongPassword);

            assertEquals(DatabaseState.UNREACHABLE, probe.check());

            String logText = log.text();
            assertTrue(logText.contains("Datenbankpruefung fehlgeschlagen"), logText);
            assertFalse(logText.contains(wrongPassword));
            assertFalse(logText.contains(database.jdbcUrl()));
            assertFalse(logText.contains("jdbc:postgresql"));
            assertFalse(logText.contains("\tat "));
            assertFalse(logText.contains("Caused by"));
        }
    }

    private JdbcDatabaseProbe probeFor(String url, String user, String password) {
        System.setProperty(Settings.DB_URL, url);
        System.setProperty(Settings.DB_USER, user);
        System.setProperty(Settings.DB_PASSWORD, password);
        System.setProperty(Settings.SECURITY_ADMIN_PASSWORD, "Dummy-Initial-Admin-Password-1");
        access = new HikariDatabaseAccess(new Settings());
        access.openPool();
        return new JdbcDatabaseProbe(access);
    }
}
