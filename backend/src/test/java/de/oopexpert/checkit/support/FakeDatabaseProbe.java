package de.oopexpert.checkit.support;

import de.oopexpert.checkit.DatabaseProbePort;
import de.oopexpert.checkit.domain.system.DatabaseState;
import de.oopexpert.oopdi.annotation.Injectable;

/** Testdouble des Ports {@link DatabaseProbePort} (Profil {@code test}); Zustand ueber {@link #setUp(boolean)} steuerbar. */
@Injectable(profiles = "test")
public class FakeDatabaseProbe extends DatabaseProbePort {

    private volatile boolean up = true;
    private volatile RuntimeException failure;

    public FakeDatabaseProbe() {
        super();
    }

    public void setUp(boolean databaseUp) {
        this.up = databaseUp;
    }

    /** Laesst die Pruefung mit einer unerwarteten Ausnahme scheitern (null = normal). */
    public void failWith(RuntimeException unexpected) {
        this.failure = unexpected;
    }

    @Override
    public DatabaseState check() {
        RuntimeException unexpected = failure;
        if (unexpected != null) {
            throw unexpected;
        }
        return up ? DatabaseState.UP : DatabaseState.UNREACHABLE;
    }
}
