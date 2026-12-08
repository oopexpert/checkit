package de.oopexpert.checkit.domain;

public record CategoryTypeAssignment(long id, CheckElementTypeName typeName, String unit, Importance importance, long version) { }
