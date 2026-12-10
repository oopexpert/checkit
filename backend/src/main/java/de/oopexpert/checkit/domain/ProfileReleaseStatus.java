package de.oopexpert.checkit.domain;

public record ProfileReleaseStatus(ProfileRelease currentRelease, boolean schemaChanged, boolean profileChanged,
        String changeToken) { }
