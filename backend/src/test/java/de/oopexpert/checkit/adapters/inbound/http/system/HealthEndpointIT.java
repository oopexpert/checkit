package de.oopexpert.checkit.adapters.inbound.http.system;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.Http;
import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestApplication;
import de.oopexpert.checkit.support.TestDatabase;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** AC1 und AC5: komplette Anwendung (Profil {@code prod}) gegen echte PostgreSQL-Datenbank; Aufruf ohne Anmeldenachweis. */
@Tag("integration")
class HealthEndpointIT {

    @Test
    void reportsOkAnonymouslyWhenDatabaseAndBackendRun() {
        TestDatabase database = SharedPostgres.newDatabase();

        try (TestApplication application = TestApplication.started(
                TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()))) {
            HttpResponse<String> response = Http.get(application.httpPort(), "/api/health");

            assertEquals(200, response.statusCode());
            assertEquals("{\"status\":\"ok\",\"components\":{\"backend\":\"ok\",\"database\":\"ok\"}}", response.body());
            assertTrue(response.headers().firstValue("Authorization").isEmpty());
            assertEquals("no-store", response.headers().firstValue("Cache-Control").orElseThrow());
        }
    }
}
