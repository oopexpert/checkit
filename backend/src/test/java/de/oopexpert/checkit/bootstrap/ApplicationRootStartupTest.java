package de.oopexpert.checkit.bootstrap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.LogCapture;
import de.oopexpert.checkit.support.TestApplication;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** AC7: Start ohne Datenbank bricht kontrolliert ab (kein HTTP-Port, keine Zugangsdaten in Meldung und Log). Ohne Docker lauffaehig. */
@Tag("server")
@Tag("startup")
class ApplicationRootStartupTest {

    private static final String PASSWORD = "geheimes-testpasswort-4711";
    private static final List<String> REQUIRED_SETTINGS = List.of("CHECKIT_DB_URL", "CHECKIT_DB_USER", "CHECKIT_DB_PASSWORD", "SECURITY_ADMIN_PASSWORD");

    @Test
    void startWithoutDatabaseAbortsAfterTheWaitTimeWithSafeMessageAndOpensNoHttpPort() throws IOException {
        int closedDatabasePort = freePort();
        int httpPort = freePort();
        String jdbcUrl = "jdbc:postgresql://127.0.0.1:" + closedDatabasePort + "/checkit";
        Map<String, String> settings = TestApplication.settingsFor(jdbcUrl, "checkit_user", PASSWORD);
        settings.put("CHECKIT_DB_STARTUP_TIMEOUT_SECONDS", "3");
        settings.put("CHECKIT_HTTP_PORT", String.valueOf(httpPort));

        try (LogCapture log = new LogCapture(); TestApplication application = new TestApplication(settings)) {
            long startedAt = System.nanoTime();
            Throwable failure = assertThrows(Throwable.class, application::start);
            Duration elapsed = Duration.ofNanos(System.nanoTime() - startedAt);

            String message = StartupFailureMessage.describe(failure);
            assertTrue(message.startsWith("Start abgebrochen: Datenbank nach 3 s nicht erreichbar"), message);
            assertTrue(elapsed.toMillis() >= 2500 && elapsed.toSeconds() < 10, "Dauer: " + elapsed);
            assertFalse(isListening(httpPort), "HTTP-Port darf nicht offen sein");

            String logText = log.text();
            assertTrue(logText.contains("Datenbank noch nicht erreichbar"), "Wartezeilen erwartet");
            assertNoLeak(message + logText, jdbcUrl);
        }
    }

    @Test
    void startWithMissingSettingsAbortsNamingOnlyTheMissingNames() {
        // Der geteilte Slice-Container (TestApplication.slice()) laesst seine Einstellungen JVM-weit stehen; je nach Klassenreihenfolge waeren
        // sie hier noch gesetzt. Der Test braucht ausdruecklich leere Einstellungen und stellt den vorigen Stand danach wieder her.
        Map<String, String> previous = new HashMap<>();
        for (String key : REQUIRED_SETTINGS) {
            previous.put(key, System.getProperty(key));
            System.clearProperty(key);
        }
        try (LogCapture log = new LogCapture(); TestApplication application = new TestApplication(Map.of())) {
            Throwable failure = assertThrows(Throwable.class, application::start);

            String message = StartupFailureMessage.describe(failure);
            assertEquals("Start abgebrochen: Pflichteinstellungen fehlen: CHECKIT_DB_URL, CHECKIT_DB_USER, CHECKIT_DB_PASSWORD, SECURITY_ADMIN_PASSWORD",
                    message);
            assertFalse(log.text().contains("\tat "));
        } finally {
            previous.forEach((key, value) -> {
                if (value != null) {
                    System.setProperty(key, value);
                }
            });
        }
    }

    static void assertNoLeak(String text, String jdbcUrl) {
        assertFalse(text.contains(PASSWORD), "Passwort im Text");
        assertFalse(text.contains(jdbcUrl), "JDBC-Adresse im Text");
        assertFalse(text.contains("jdbc:postgresql"), "JDBC-Praefix im Text");
        assertFalse(text.contains("\tat "), "Stacktrace im Text");
        assertFalse(text.contains("Caused by"), "Ursachenkette im Text");
    }

    private static int freePort() throws IOException {
        try (ServerSocket socket = new ServerSocket(0)) {
            return socket.getLocalPort();
        }
    }

    private static boolean isListening(int port) {
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress("127.0.0.1", port), 500);
            return true;
        } catch (IOException e) {
            return false;
        }
    }
}
