package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.SharedPostgres;
import de.oopexpert.checkit.support.TestApplication;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("integration")
class RouteInventoryIT {
    @Test
    void noRouteDeliversAssignmentLog() {
        var database = SharedPostgres.newDatabase();
        try (TestApplication application = TestApplication.started(
                TestApplication.settingsFor(database.jdbcUrl(), database.user(), database.password()))) {
            var routes = application.registeredRoutes();
            assertTrue(routes.contains("GET /api/clients"), routes.toString());
            assertFalse(routes.stream().anyMatch(route -> route.toLowerCase(java.util.Locale.ROOT).contains("assignment-log")
                    || route.toLowerCase(java.util.Locale.ROOT).contains("assignment_log")), routes.toString());
        }
    }
}
