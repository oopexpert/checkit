package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.io.IOException;
import java.io.InputStream;
import java.util.Properties;
import org.junit.jupiter.api.Test;

/**
 * AC4 (Log): Hikari loggt Verbindungsfehler (WARN, PoolBase) mit Stacktrace und Host/Port; das wird erst nach laengerem
 * Ausfall sichtbar und ist daher nicht per Kurzlauf pruefbar. Dieser Test sichert die Konfiguration ab, die es unterdrueckt.
 */
class LoggingConfigurationTest {

    @Test
    void hikariLoggingIsLimitedToErrors() throws IOException {
        Properties properties = new Properties();
        try (InputStream stream = getClass().getClassLoader().getResourceAsStream("simplelogger.properties")) {
            assertNotNull(stream, "simplelogger.properties fehlt");
            properties.load(stream);
        }

        assertEquals("error", properties.getProperty("org.slf4j.simpleLogger.log.com.zaxxer.hikari"));
    }
}
