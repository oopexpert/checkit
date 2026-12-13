package de.oopexpert.checkit.domain.schema;

public record UnitUnderTest(long id, UnitUnderTestName name, long categoryId, String categoryName, long version) { }
