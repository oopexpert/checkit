package de.oopexpert.checkit.adapters.shared;

/** Fehlende oder unplausible Konfiguration. Die Meldung nennt nur Namen von Einstellungen, nie Werte. */
public class ConfigurationException extends StartupException {

    public ConfigurationException(String safeMessage) {
        super(safeMessage);
    }
}
