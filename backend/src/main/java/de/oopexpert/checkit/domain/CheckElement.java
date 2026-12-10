package de.oopexpert.checkit.domain;

public record CheckElement(long id, CheckElementTypeName typeName, String unit, DefaultQuantity defaultQuantity, long version) { }
