package de.oopexpert.checkit.domain.system;

import java.util.Objects;

/** Statusbericht ueber Backend und Datenbank. Der Gesamtstatus ist {@code ERROR}, sobald eine Komponente nicht {@code OK} ist. */
public record StatusReport(Overall overall, ComponentState backend, ComponentState database) {

    public StatusReport {
        Objects.requireNonNull(overall, "overall");
        Objects.requireNonNull(backend, "backend");
        Objects.requireNonNull(database, "database");
    }

    public static StatusReport of(ComponentState backend, ComponentState database) {
        boolean allOk = backend == ComponentState.OK && database == ComponentState.OK;
        return new StatusReport(allOk ? Overall.OK : Overall.ERROR, backend, database);
    }

    public boolean isOk() {
        return overall == Overall.OK;
    }
}
