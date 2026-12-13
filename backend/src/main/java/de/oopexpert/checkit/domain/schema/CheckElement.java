package de.oopexpert.checkit.domain.schema;

public record CheckElement(long id, CheckElementTypeName typeName, String unit, DefaultQuantity defaultQuantity, long version) { }
