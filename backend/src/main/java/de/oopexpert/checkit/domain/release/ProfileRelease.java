package de.oopexpert.checkit.domain.release;

import java.time.Instant;

public record ProfileRelease(int releaseNumber, Instant releasedAt, String releasedBy) { }
