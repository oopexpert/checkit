package de.oopexpert.checkit.domain;

import java.time.Instant;
import java.util.UUID;

/** A check header with user-facing profile snapshot values and no database identifier. */
public record Check(UUID id, String profile, int releaseNumber, Instant createdAt, String createdBy, CheckState state) { }
