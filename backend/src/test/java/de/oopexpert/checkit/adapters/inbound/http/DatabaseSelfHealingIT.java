package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.Http;
import de.oopexpert.checkit.support.LogCapture;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TcpRelay;
import de.oopexpert.checkit.support.TestApplication;
import de.oopexpert.checkit.support.TestDatabase;
import java.io.IOException;
import java.net.http.HttpResponse;
import java.time.Duration;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/**
 * AC2, AC3, AC4 Ende zu Ende: Ein TCP-Relay zwischen Anwendung und Datenbank wird geschlossen ("Datenbank faellt aus") und
 * auf demselben Port wieder geoeffnet ("Datenbank kommt zurueck"); die Anwendung wird dabei nicht neu gestartet.
 */
@Tag("integration")
class DatabaseSelfHealingIT {

    private static final String OK_BODY = "{\"status\":\"ok\",\"components\":{\"backend\":\"ok\",\"database\":\"ok\"}}";
    private static final String DOWN_BODY =
            "{\"status\":\"error\",\"components\":{\"backend\":\"ok\",\"database\":\"unreachable\"}}";
    private static final Duration LIMIT = Duration.ofMillis(3500);

    @Test
    void reportsErrorWithinTimeLimitWhenDatabaseIsDownAndOkAgainAfterItReturns() throws IOException {
        TestDatabase database = SharedPostgres.newDatabase();

        try (LogCapture log = new LogCapture();
                TcpRelay relay = new TcpRelay(database.host(), database.port()).start();
                TestApplication application = TestApplication.started(TestApplication.settingsFor(
                        database.jdbcUrl(relay.host(), relay.port()), database.user(), database.password()))) {
            int port = application.httpPort();
            assertEquals(OK_BODY, Http.get(port, "/api/health").body());

            relay.stop();
            long startedAt = System.nanoTime();
            HttpResponse<String> down = Http.get(port, "/api/health");
            Duration elapsed = Duration.ofNanos(System.nanoTime() - startedAt);

            assertEquals(503, down.statusCode());
            assertEquals(DOWN_BODY, down.body());
            assertTrue(elapsed.compareTo(LIMIT) < 0, "Antwortzeit: " + elapsed);

            String logText = log.text();
            assertTrue(logText.contains("Datenbankpruefung fehlgeschlagen"), "Warnung erwartet");
            assertFalse(logText.contains(database.password()), "Passwort im Log");
            assertFalse(logText.contains("jdbc:postgresql"), "JDBC-Adresse im Log");
            assertFalse(logText.contains("\tat "), "Stacktrace im Log");
            assertFalse(logText.contains("Caused by"), "Ursachenkette im Log");
            assertFalse(down.body().contains(database.password()));

            relay.start();
            HttpResponse<String> healed = Http.get(port, "/api/health");

            assertEquals(200, healed.statusCode());
            assertEquals(OK_BODY, healed.body());
        }
    }
}
