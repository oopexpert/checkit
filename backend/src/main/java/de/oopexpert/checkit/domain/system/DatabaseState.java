package de.oopexpert.checkit.domain.system;

/** Ergebnis der Datenbankpruefung, wie es der Port liefert. */
public enum DatabaseState {
    UP,
    UNREACHABLE;

    public ComponentState toComponentState() {
        return this == UP ? ComponentState.OK : ComponentState.UNREACHABLE;
    }
}
