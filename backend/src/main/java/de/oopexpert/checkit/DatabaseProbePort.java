package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.system.DatabaseState;
import de.oopexpert.oopdi.annotation.Injectable;

/**
 * Port: Pruefung der Datenbankerreichbarkeit. Konkrete Vertragsklasse im Wurzelpackage (Konvention K2), in keinem
 * Betriebsprofil aktiv; Adapter und Testdoubles erben davon und tragen das Profil {@code prod} bzw. {@code test}.
 */
@Injectable(profiles = "port")
public class DatabaseProbePort {

    public DatabaseProbePort() {
        // Vertragsklasse ohne Zustand
    }

    /** Prueft die Datenbank und liefert {@code UP} oder {@code UNREACHABLE}; wirft keine Ausnahme fuer einen Ausfall. */
    public DatabaseState check() {
        throw new UnsupportedOperationException("Port ohne Adapter");
    }
}
