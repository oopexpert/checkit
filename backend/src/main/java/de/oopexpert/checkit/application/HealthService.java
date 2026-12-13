package de.oopexpert.checkit.application;

import de.oopexpert.checkit.DatabaseProbePort;
import de.oopexpert.checkit.domain.system.ComponentState;
import de.oopexpert.checkit.domain.system.StatusReport;
import de.oopexpert.oopdi.annotation.Injectable;

/** Anwendungsfall: Statusbericht. Das Backend gilt als {@code OK}, solange dieser Code laeuft. */
@Injectable
public class HealthService {

    private final DatabaseProbePort databaseProbe;

    public HealthService(DatabaseProbePort databaseProbe) {
        this.databaseProbe = databaseProbe;
    }

    public StatusReport check() {
        ComponentState database = databaseProbe.check().toComponentState();
        return StatusReport.of(ComponentState.OK, database);
    }
}
