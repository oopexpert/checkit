package de.oopexpert.checkit.domain.check;

/** A tenant-scoped check query; a null owner means the caller may see every check for the tenant. */
public record CheckScope(long clientId, String owner) { }
