package de.oopexpert.checkit.bootstrap;

import static org.junit.jupiter.api.Assertions.assertEquals;

import de.oopexpert.checkit.application.HealthService;
import de.oopexpert.checkit.support.FakeDatabaseProbe;
import de.oopexpert.oopdi.OOPDI;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/**
 * AC8: DI-Durchstich. Der Container baut den Graphen im Profil {@code test} (Fake) und {@code prod} (JDBC) fehlerfrei auf;
 * die Statusbewertung folgt dem ausgetauschten Fake. Die oopdi-Regeln selbst belegt {@code ArchitectureTest}.
 */
@Tag("server")
@Tag("startup")
class ApplicationWiringTest {

    @Test
    void testProfileGraphIsValidAndServiceFollowsTheFake() {
        try (OOPDI<ApplicationRoot> container = new OOPDI<>(ApplicationRoot.class, "test")) {
            container.startup();
            container.validate();
            HealthService service = container.getInstance(HealthService.class);
            FakeDatabaseProbe probe = container.getInstance(FakeDatabaseProbe.class);

            probe.setUp(true);
            assertEquals("OK", service.check().overall().name());

            probe.setUp(false);
            assertEquals("ERROR", service.check().overall().name());
            assertEquals("UNREACHABLE", service.check().database().name());
        }
    }

    @Test
    void prodProfileGraphIsValidWithoutTouchingExternalSystems() {
        try (OOPDI<ApplicationRoot> container = new OOPDI<>(ApplicationRoot.class, "prod")) {
            container.startup();
            container.validate();
        }
    }
}
