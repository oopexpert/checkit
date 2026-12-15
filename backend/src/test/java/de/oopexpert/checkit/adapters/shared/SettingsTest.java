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
            Settings.HTTP_HOST, Settings.HTTP_PORT, Settings.SECURITY_ADMIN_PASSWORD, Settings.PASSWORD_HASH_ITERATIONS,
            Settings.COOKIE_SECURE,
            "CHECKIT_TEST_ONLY");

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

    @Test
    void passwordHashIterationOverrideAcceptsOnlyExplicitReducedStrengthValues() {
        assertTrue(settings.passwordHashIterationsOverride().isEmpty());

        System.setProperty(Settings.PASSWORD_HASH_ITERATIONS, "   ");
        assertTrue(settings.passwordHashIterationsOverride().isEmpty());
        assertPasswordHashIterations("1000", 1000);
        assertPasswordHashIterations("599999", 599999);

        for (String invalid : List.of("999", "600000", "abc", "-1")) {
            System.setProperty(Settings.PASSWORD_HASH_ITERATIONS, invalid);
            ConfigurationException error = assertThrows(ConfigurationException.class,
                    settings::passwordHashIterationsOverride);
            assertTrue(error.getMessage().contains(Settings.PASSWORD_HASH_ITERATIONS));
            assertFalse(error.getMessage().contains(invalid));
        }
    }

    @Test
    void requireAllRejectsInvalidHashOverrideBeforeStartupWithoutPrintingItsValue() {
        setCompleteConfiguration();
        System.setProperty(Settings.PASSWORD_HASH_ITERATIONS, "private-invalid-value");

        ConfigurationException error = assertThrows(ConfigurationException.class, settings::requireAll);

        assertTrue(error.getMessage().contains(Settings.PASSWORD_HASH_ITERATIONS));
        assertFalse(error.getMessage().contains("private-invalid-value"));
    }

    @Test
    void requireAllAcceptsMissingOrValidHashOverride() {
        setCompleteConfiguration();
        settings.requireAll();

        System.setProperty(Settings.PASSWORD_HASH_ITERATIONS, "1000");
        settings.requireAll();
    }

    @Test
    void reducedHashOverrideCannotBeCombinedWithSecureCookies() {
        setCompleteConfiguration();
        System.setProperty(Settings.PASSWORD_HASH_ITERATIONS, "1000");
        System.setProperty(Settings.COOKIE_SECURE, "true");

        ConfigurationException error = assertThrows(ConfigurationException.class, settings::requireAll);

        assertTrue(error.getMessage().contains(Settings.PASSWORD_HASH_ITERATIONS));
        assertTrue(error.getMessage().contains(Settings.COOKIE_SECURE));
        assertFalse(error.getMessage().contains("1000"));
        assertFalse(error.getMessage().contains("true"));

        System.clearProperty(Settings.COOKIE_SECURE);
        settings.requireAll();

        System.clearProperty(Settings.PASSWORD_HASH_ITERATIONS);
        System.setProperty(Settings.COOKIE_SECURE, "true");
        settings.requireAll();
    }

    private static void setCompleteConfiguration() {
        System.setProperty(Settings.DB_URL, "jdbc:postgresql://localhost:5432/x");
        System.setProperty(Settings.DB_USER, "u");
        System.setProperty(Settings.DB_PASSWORD, "p");
        System.setProperty(Settings.SECURITY_ADMIN_PASSWORD, "Dummy-Initial-Admin-Password-1");
    }

    private void assertPasswordHashIterations(String raw, int expected) {
        System.setProperty(Settings.PASSWORD_HASH_ITERATIONS, raw);
        assertEquals(expected, settings.passwordHashIterationsOverride().orElseThrow());
    }
}
