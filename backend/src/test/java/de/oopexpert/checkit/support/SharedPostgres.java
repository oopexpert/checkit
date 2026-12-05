package de.oopexpert.checkit.support;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.UUID;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * JVM-weit geteilter PostgreSQL-Container (zufaelliger Host-Port, Aufraeumen durch Ryuk und Shutdown-Hook). Jede
 * Testklasse bekommt mit {@link #newDatabase()} eine eigene frische Datenbank.
 */
public final class SharedPostgres {

    private static final String IMAGE = "postgres:18-alpine";

    private static PostgreSQLContainer container;

    private SharedPostgres() {
    }

    public static synchronized TestDatabase newDatabase() {
        PostgreSQLContainer postgres = runningContainer();
        String name = "test_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try (Connection connection = DriverManager.getConnection(
                postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
                Statement statement = connection.createStatement()) {
            statement.execute("CREATE DATABASE " + name);
        } catch (SQLException e) {
            throw new IllegalStateException("Testdatenbank konnte nicht angelegt werden", e);
        }
        return new TestDatabase(postgres.getHost(), postgres.getMappedPort(PostgreSQLContainer.POSTGRESQL_PORT), name,
                postgres.getUsername(), postgres.getPassword());
    }

    private static PostgreSQLContainer runningContainer() {
        if (container == null) {
            PostgreSQLContainer started = new PostgreSQLContainer(IMAGE);
            started.start();
            Runtime.getRuntime().addShutdownHook(new Thread(started::stop, "stop-test-postgres"));
            container = started;
        }
        return container;
    }
}
