package de.oopexpert.checkit.bootstrap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.support.LogCapture;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestApplication;
import de.oopexpert.checkit.support.TestDatabase;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Map;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** AC6/AC7: scheitert die Migration (hier: fremdes Schema ohne Historie), startet kein HTTP; die Meldung bleibt ohne Details. */
@Tag("integration")
class MigrationFailureIT {

    @Test
    void failedMigrationAbortsStartWithoutHttpAndWithoutLeaks() throws SQLException, IOException {
        TestDatabase database = SharedPostgres.newDatabase();
        try (Connection connection = DriverManager.getConnection(database.jdbcUrl(), database.user(), database.password());
                Statement statement = connection.createStatement()) {
            statement.execute("CREATE TABLE fremdobjekt (id INT)");
        }
        int httpPort;
        try (ServerSocket socket = new ServerSocket(0)) {
            httpPort = socket.getLocalPort();
        }
        Map<String, String> settings = TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password());
        settings.put("CHECKIT_HTTP_PORT", String.valueOf(httpPort));

        try (LogCapture log = new LogCapture(); TestApplication application = new TestApplication(settings)) {
            Throwable failure = assertThrows(Throwable.class, application::start);

            String message = StartupFailureMessage.describe(failure);
            assertEquals("Start abgebrochen: Datenbankmigration fehlgeschlagen (FlywayException)", message);
            assertFalse(isListening(httpPort), "HTTP darf nach fehlgeschlagener Migration nicht starten");
            assertFalse(log.text().contains(database.password()));
            assertFalse(log.text().contains("\tat "));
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
