package de.oopexpert.checkit.domain.check;

/** Internal persistence key for one required item and its quality type. */
public record CheckEntryKey(long unitId, long assignmentId, long qualityId) { }
