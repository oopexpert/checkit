package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.TestApplication;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

@Tag("server")
class RouteInventoryTest {
    @Test
    void managerRoutesAreRegisteredWithoutExposingAssignmentLog() {
        try (TestApplication application = TestApplication.slice()) {
            var routes = application.registeredRoutes();
            assertTrue(routes.contains("GET /api/clients"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{name}"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/categories"), routes.toString());
            assertTrue(routes.contains("POST /api/clients/{client}/categories"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/categories/{category}"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/categories/{category}"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{client}/categories/{category}"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/profiles"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/checkable-profiles"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/checks"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/checks/{check}"), routes.toString());
            assertTrue(routes.contains("POST /api/clients/{client}/checks/{check}/completion"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{client}/checks/{check}/completion"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{client}/checks/{check}"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/checks/{check}"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/checks/{check}/units/{unit}/items/{item}/quantity"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/checks/{check}/units/{unit}/items/{item}/ratings/{quality}"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/checks/{check}/units/{unit}/items/{item}/ratings/{quality}/reason"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/checks/{check}/units/{unit}/items/{item}/ratings/{quality}/comment"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/checks/{check}/units/{unit}/items/{item}/ratings"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/checks/{check}/units/{unit}/items/{item}/reason"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/checks/{check}/units/{unit}/reason"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/checks/{check}/units/{unit}/items/{item}/quantity"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/checks/{check}/units/{unit}/items/{item}/ratings/{quality}"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/checks/{check}"), routes.toString());
            assertTrue(routes.contains("POST /api/clients/{client}/profiles"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/profiles/{profile}"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/profiles/{profile}"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{client}/profiles/{profile}"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/profiles/{profile}/release"), routes.toString());
            assertTrue(routes.contains("POST /api/clients/{client}/profiles/{profile}/releases"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/profiles/{profile}/quality-element-types"), routes.toString());
            assertTrue(routes.contains("POST /api/clients/{client}/profiles/{profile}/quality-element-types"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/profiles/{profile}/quality-element-types/{qualityElementType}"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/profiles/{profile}/quality-element-types/{qualityElementType}"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{client}/profiles/{profile}/quality-element-types/{qualityElementType}"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/profiles/{profile}/quality-elements"), routes.toString());
            assertTrue(routes.contains("POST /api/clients/{client}/profiles/{profile}/quality-elements"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{client}/profiles/{profile}/quality-elements/{category}/{checkElementType}/{qualityElementType}"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/profiles/{profile}/required-ratings"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/check-element-types"), routes.toString());
            assertTrue(routes.contains("POST /api/clients/{client}/check-element-types"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/check-element-types/{type}"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/check-element-types/{type}"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{client}/check-element-types/{type}"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/units-under-test"), routes.toString());
            assertTrue(routes.contains("POST /api/clients/{client}/units-under-test"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/units-under-test/{unit}"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/units-under-test/{unit}"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{client}/units-under-test/{unit}"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/categories/{category}/check-element-types"), routes.toString());
            assertTrue(routes.contains("POST /api/clients/{client}/categories/{category}/check-element-types"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/categories/{category}/check-element-types/{type}"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{client}/categories/{category}/check-element-types/{type}"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/units-under-test/{unit}/check-elements"), routes.toString());
            assertTrue(routes.contains("POST /api/clients/{client}/units-under-test/{unit}/check-elements"), routes.toString());
            assertTrue(routes.contains("PUT /api/clients/{client}/units-under-test/{unit}/check-elements/{type}"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{client}/units-under-test/{unit}/check-elements/{type}"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/managers"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/manager-candidates"), routes.toString());
            assertTrue(routes.contains("POST /api/clients/{client}/managers"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{client}/managers/{username}"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/inspectors"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/inspector-candidates"), routes.toString());
            assertTrue(routes.contains("POST /api/clients/{client}/inspectors"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{client}/inspectors/{username}"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/associates"), routes.toString());
            assertTrue(routes.contains("GET /api/clients/{client}/associate-candidates"), routes.toString());
            assertTrue(routes.contains("POST /api/clients/{client}/associates"), routes.toString());
            assertTrue(routes.contains("DELETE /api/clients/{client}/associates/{username}"), routes.toString());
            assertTrue(routes.contains("GET /api/my/clients"), routes.toString());
            assertTrue(routes.contains("GET /api/my/clients/{client}"), routes.toString());
            assertTrue(routes.contains("GET /api/my/recent-changes"), routes.toString());
            assertFalse(routes.stream().anyMatch(route -> route.toLowerCase(java.util.Locale.ROOT).contains("assignment-log")
                    || route.toLowerCase(java.util.Locale.ROOT).contains("assignment_log")), routes.toString());
        }
    }
}
