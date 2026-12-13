package de.oopexpert.checkit.domain.identity;

import java.util.Objects;

/** Opaque session credential. Its value must never be exposed by diagnostics. */
public record SessionToken(String value) {
    private static final String MASKED_VALUE = "[REDACTED]";

    public SessionToken {
        Objects.requireNonNull(value, "value");
    }

    @Override
    public String toString() {
        return MASKED_VALUE;
    }
}
