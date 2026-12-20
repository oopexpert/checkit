package de.oopexpert.checkit.domain.check;
import de.oopexpert.checkit.domain.shared.ErrorCodes;


public class UnitExcludedException extends RuntimeException {
    public UnitExcludedException() { super(ErrorCodes.UNIT_EXCLUDED); }
}
