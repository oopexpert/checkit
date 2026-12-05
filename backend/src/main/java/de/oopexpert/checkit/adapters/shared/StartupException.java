package de.oopexpert.checkit.adapters.shared;

/**
 * Fehler beim Start der Anwendung, dessen Meldung gefahrlos angezeigt werden darf (keine Zugangsdaten, keine
 * Verbindungszeichenfolge, kein Stacktrace). Nur solche Meldungen erreichen die Konsole.
 */
public class StartupException extends RuntimeException {

    public StartupException(String safeMessage) {
        super(safeMessage);
    }

    public StartupException(String safeMessage, Throwable cause) {
        super(safeMessage, cause);
    }
}
