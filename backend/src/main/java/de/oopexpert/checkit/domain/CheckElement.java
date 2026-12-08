package de.oopexpert.checkit.domain;

public record CheckElement(long id, CheckElementTypeName typeName, String unit, MaxValue maxValue, long version) { }
