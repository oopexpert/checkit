package de.oopexpert.checkit.domain.schema;

public record CategoryTypeAssignment(long id, CheckElementTypeName typeName, String unit, Importance importance, long version) { }
