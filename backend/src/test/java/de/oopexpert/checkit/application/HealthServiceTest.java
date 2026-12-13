package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.domain.system.ComponentState;
import de.oopexpert.checkit.domain.system.Overall;
import de.oopexpert.checkit.domain.system.StatusReport;
import de.oopexpert.checkit.support.FakeDatabaseProbe;
import org.junit.jupiter.api.Test;

/** AC8: die Statusbewertung mit austauschbarer Datenbankpruefung (Unit-Test, Einzelklasse mit Fake konstruiert). */
class HealthServiceTest {

    private final FakeDatabaseProbe probe = new FakeDatabaseProbe();
    private final HealthService service = new HealthService(probe);

    @Test
    void databaseUpGivesOverallOk() {
        probe.setUp(true);

        StatusReport report = service.check();

        assertEquals(new StatusReport(Overall.OK, ComponentState.OK, ComponentState.OK), report);
        assertTrue(report.isOk());
    }

    @Test
    void databaseDownGivesOverallErrorAndBackendStaysOk() {
        probe.setUp(false);

        StatusReport report = service.check();

        assertEquals(new StatusReport(Overall.ERROR, ComponentState.OK, ComponentState.UNREACHABLE), report);
        assertFalse(report.isOk());
    }

    @Test
    void resultFollowsTheProbeAtEveryCall() {
        probe.setUp(false);
        assertFalse(service.check().isOk());

        probe.setUp(true);
        assertTrue(service.check().isOk());
    }
}
