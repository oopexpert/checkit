package de.oopexpert.checkit.adapters.shared;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class SettingsTest {

    private static final List<String> KEYS = List.of(
            Settings.DB_URL, Settings.DB_USER, Settings.DB_PASSWORD, Settings.DB_STARTUP_TIMEOUT_SECONDS,
            Settings.HTTP_HOST, Settings.HTTP_PORT, Settings.SECURITY_ADMIN_PASSWORD, "CHECKIT_TEST_ONLY");

    private final Settings settings = new Settings();

    @AfterEach
    void clearProperties() {
        KEYS.forEach(System::clearProperty);
    }

    @Test
    void systemPropertyIsRead() {
        System.setProperty("CHECKIT_TEST_ONLY", "wert");

        assertEquals("wert", settings.get("CHECKIT_TEST_ONLY").orElseThrow());
    }

    @Test
    void systemPropertyWinsOverEnvironment() {
        // PATH existiert in jeder Umgebung (Windows: Gross-/Kleinschreibung egal)
        assertTrue(settings.get("PATH").isPresent());
        System.setProperty("PATH", "ueberschrieben");
        try {
            assertEquals("ueberschrieben", settings.get("PATH").orElseThrow());
        } finally {
            System.clearProperty("PATH");
        }
    }

    @Test
    void blankValuesCountAsMissing() {
        System.setProperty("CHECKIT_TEST_ONLY", "   ");

        assertFalse(settings.get("CHECKIT_TEST_ONLY").isPresent());
    }

    @Test
    void requireAllReportsAllMissingNamesAndNoValues() {
        System.setProperty(Settings.DB_USER, "geheimer-benutzer");

        ConfigurationException error = assertThrows(ConfigurationException.class, settings::requireAll);

        assertTrue(error.getMessage().contains(Settings.DB_URL));
        assertTrue(error.getMessage().contains(Settings.DB_PASSWORD));
        assertFalse(error.getMessage().contains(Settings.DB_USER));
        assertFalse(error.getMessage().contains("geheimer-benutzer"));
    }

    @Test
    void requireAllRejectsNonPostgresUrlWithoutPrintingIt() {
        System.setProperty(Settings.DB_URL, "jdbc:mysql://geheimhost/db");
        System.setProperty(Settings.DB_USER, "u");
        System.setProperty(Settings.DB_PASSWORD, "p");
        System.setProperty(Settings.SECURITY_ADMIN_PASSWORD, "Dummy-Initial-Admin-Password-1");

        ConfigurationException error = assertThrows(ConfigurationException.class, settings::requireAll);

        assertTrue(error.getMessage().contains(Settings.DB_URL));
        assertFalse(error.getMessage().contains("geheimhost"));
    }

    @Test
    void requireAllAcceptsCompleteConfigurationWithDefaults() {
        System.setProperty(Settings.DB_URL, "jdbc:postgresql://localhost:5432/x");
        System.setProperty(Settings.DB_USER, "u");
        System.setProperty(Settings.DB_PASSWORD, "p");
        System.setProperty(Settings.SECURITY_ADMIN_PASSWORD, "Dummy-Initial-Admin-Password-1");

        settings.requireAll();

        assertEquals(60, settings.dbStartupTimeoutSeconds());
        assertEquals(8080, settings.httpPort());
        assertEquals("0.0.0.0", settings.httpHost());
    }

    @Test
    void invalidNumbersAreRejectedByName() {
        System.setProperty(Settings.DB_STARTUP_TIMEOUT_SECONDS, "abc");
        assertThrows(ConfigurationException.class, settings::dbStartupTimeoutSeconds);

        System.setProperty(Settings.DB_STARTUP_TIMEOUT_SECONDS, "0");
        assertThrows(ConfigurationException.class, settings::dbStartupTimeoutSeconds);

        System.setProperty(Settings.HTTP_PORT, "70000");
        assertThrows(ConfigurationException.class, settings::httpPort);
    }

    @Test
    void seedPasswordMustBeAtLeastTwelveCharactersAndOnlyItsNameIsReported() {
        System.setProperty(Settings.DB_URL, "jdbc:postgresql://localhost:5432/x");
        System.setProperty(Settings.DB_USER, "u");
        System.setProperty(Settings.DB_PASSWORD, "p");
        System.setProperty(Settings.SECURITY_ADMIN_PASSWORD, "short");
        ConfigurationException error = assertThrows(ConfigurationException.class, settings::requireAll);
        assertTrue(error.getMessage().contains(Settings.SECURITY_ADMIN_PASSWORD));
        assertFalse(error.getMessage().contains("short"));
    }
}
