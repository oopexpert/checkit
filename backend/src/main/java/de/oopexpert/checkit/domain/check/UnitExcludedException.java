package de.oopexpert.checkit.domain.check;

public class UnitExcludedException extends RuntimeException {
    public UnitExcludedException() { super("UNIT_EXCLUDED"); }
}
