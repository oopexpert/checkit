package de.oopexpert.checkit.domain;

import java.time.OffsetDateTime;

/** A persisted matrix cell; the names are the public identity, never the database identifiers. */
public record QualityElement(String category, String checkElementType, String qualityElementType,
        OffsetDateTime createdAt, String createdBy) { }
