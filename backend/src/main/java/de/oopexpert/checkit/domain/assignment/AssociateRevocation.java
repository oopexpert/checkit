package de.oopexpert.checkit.domain.assignment;

/** Ergebnis der Zugehoerigen-Kaskade; jede Flagge entspricht einer tatsaechlich entzogenen Permission. */
public record AssociateRevocation(boolean associateRevoked, boolean inspectorRevoked) { }
