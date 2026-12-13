package de.oopexpert.checkit.domain.release;

public record ProfileReleaseStatus(ProfileRelease currentRelease, boolean schemaChanged, boolean profileChanged,
        String changeToken) { }
