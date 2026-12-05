package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.adapters.shared.StartupException;

/** Die Datenbank wurde innerhalb der Wartezeit beim Start nicht erreichbar. Die Meldung enthaelt keine Zugangsdaten. */
public class DatabaseNotReadyException extends StartupException {

    public DatabaseNotReadyException(String safeMessage) {
        super(safeMessage);
    }
}
