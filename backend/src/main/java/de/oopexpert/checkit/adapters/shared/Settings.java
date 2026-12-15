package de.oopexpert.checkit.adapters.shared;

import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Zentrale Konfiguration (Konvention K6): liest zuerst die Systemeigenschaft, dann die Umgebungsvariable. Leere Werte
 * gelten als nicht gesetzt. Fehlermeldungen nennen nur Namen, nie Werte.
 */
@Injectable
public class Settings {

    public static final String DB_URL = "CHECKIT_DB_URL";
    public static final String DB_USER = "CHECKIT_DB_USER";
    public static final String DB_PASSWORD = "CHECKIT_DB_PASSWORD";
    public static final String DB_STARTUP_TIMEOUT_SECONDS = "CHECKIT_DB_STARTUP_TIMEOUT_SECONDS";
    public static final String HTTP_HOST = "CHECKIT_HTTP_HOST";
    public static final String HTTP_PORT = "CHECKIT_HTTP_PORT";
    public static final String SECURITY_ADMIN_PASSWORD = "SECURITY_ADMIN_PASSWORD";
    public static final String ALLOWED_ORIGINS = "CHECKIT_ALLOWED_ORIGINS";
    public static final String COOKIE_SECURE = "CHECKIT_COOKIE_SECURE";
    public static final String CSRF_SECRET = "CHECKIT_CSRF_SECRET";
    public static final String PASSWORD_HASH_ITERATIONS = "CHECKIT_PASSWORD_HASH_ITERATIONS";
    public static final String DEFAULT_ALLOWED_ORIGINS = "http://localhost:18081,http://127.0.0.1:18081,http://localhost:5173,http://127.0.0.1:5173";

    public static final int DEFAULT_DB_STARTUP_TIMEOUT_SECONDS = 60;
    public static final String DEFAULT_HTTP_HOST = "0.0.0.0";
    public static final int DEFAULT_HTTP_PORT = 8080;

    private static final String JDBC_POSTGRESQL_PREFIX = "jdbc:postgresql:";
    private static final int MAX_DB_STARTUP_TIMEOUT_SECONDS = 600;
    private static final int MAX_PORT = 65535;
    private static final int MIN_PASSWORD_HASH_ITERATIONS = 1000;
    private static final int MAX_PASSWORD_HASH_ITERATIONS = 599999;

    public Settings() {
        // Konfiguration wird bei jedem Zugriff frisch gelesen (Tests setzen Systemeigenschaften pro Testklasse)
    }

    public Optional<String> get(String key) {
        String value = System.getProperty(key);
        if (isBlank(value)) {
            value = System.getenv(key);
        }
        return isBlank(value) ? Optional.empty() : Optional.of(value);
    }

    public String require(String key) {
        return get(key).orElseThrow(() -> new ConfigurationException("Pflichteinstellung fehlt: " + key));
    }

    public int getInt(String key, int defaultValue, int min, int max) {
        Optional<String> raw = get(key);
        if (raw.isEmpty()) {
            return defaultValue;
        }
        return parseInt(raw.get(), key, min, max);
    }

    public int dbStartupTimeoutSeconds() {
        return getInt(DB_STARTUP_TIMEOUT_SECONDS, DEFAULT_DB_STARTUP_TIMEOUT_SECONDS, 1, MAX_DB_STARTUP_TIMEOUT_SECONDS);
    }

    public String httpHost() {
        return get(HTTP_HOST).orElse(DEFAULT_HTTP_HOST);
    }

    public int httpPort() {
        return getInt(HTTP_PORT, DEFAULT_HTTP_PORT, 0, MAX_PORT);
    }

    /** Prueft alle Pflichtwerte und meldet fehlende Namen gesammelt. */
    public void requireAll() {
        List<String> missing = new ArrayList<>();
        for (String key : List.of(DB_URL, DB_USER, DB_PASSWORD, SECURITY_ADMIN_PASSWORD)) {
            if (get(key).isEmpty()) {
                missing.add(key);
            }
        }
        if (!missing.isEmpty()) {
            throw new ConfigurationException("Pflichteinstellungen fehlen: " + String.join(", ", missing));
        }
        if (get(SECURITY_ADMIN_PASSWORD).isPresent() && require(SECURITY_ADMIN_PASSWORD).length() < 12) {
            throw new ConfigurationException("Einstellung muss mindestens 12 Zeichen enthalten: " + SECURITY_ADMIN_PASSWORD);
        }
        if (!require(DB_URL).startsWith(JDBC_POSTGRESQL_PREFIX)) {
            throw new ConfigurationException("Einstellung ist keine PostgreSQL-JDBC-Adresse: " + DB_URL);
        }
        dbStartupTimeoutSeconds();
        httpPort();
        if (passwordHashIterationsOverride().isPresent() && cookieSecure()) {
            throw new ConfigurationException("Einstellungen duerfen nicht gemeinsam gesetzt sein: "
                    + PASSWORD_HASH_ITERATIONS + ", " + COOKIE_SECURE);
        }
        allowedOrigins();
    }

    public String securityAdminPassword() {
        return require(SECURITY_ADMIN_PASSWORD);
    }

    public boolean cookieSecure() {
        String value = get(COOKIE_SECURE).orElse("false");
        if (value.equalsIgnoreCase("true")) return true;
        if (value.equalsIgnoreCase("false")) return false;
        throw new ConfigurationException("Einstellung muss true oder false sein: " + COOKIE_SECURE);
    }

    public java.util.Set<String> allowedOrigins() {
        return java.util.Arrays.stream(get(ALLOWED_ORIGINS).orElse(DEFAULT_ALLOWED_ORIGINS).split(","))
                .map(String::trim).filter(origin -> !origin.isEmpty()).collect(java.util.stream.Collectors.toUnmodifiableSet());
    }

    public String csrfSecret() {
        return get(CSRF_SECRET).orElse("");
    }

    public String csrfSecretOrNull() {
        return get(CSRF_SECRET).orElse(null);
    }

    public Optional<Integer> passwordHashIterationsOverride() {
        return get(PASSWORD_HASH_ITERATIONS).map(raw -> parseInt(raw, PASSWORD_HASH_ITERATIONS,
                MIN_PASSWORD_HASH_ITERATIONS, MAX_PASSWORD_HASH_ITERATIONS));
    }

    private static int parseInt(String raw, String key, int min, int max) {
        int value;
        try {
            value = Integer.parseInt(raw.trim());
        } catch (NumberFormatException invalidNumber) {
            throw new ConfigurationException("Einstellung ist keine ganze Zahl: " + key);
        }
        if (value < min || value > max) {
            throw new ConfigurationException("Einstellung ausserhalb des erlaubten Bereichs: " + key);
        }
        return value;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
