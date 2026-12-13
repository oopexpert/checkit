package de.oopexpert.checkit.domain.client;

import java.time.Instant;

public record RecentChange(String kind, long objectId, long clientId, String name, String clientName,
        Instant updatedAt, Instant createdAt, String updatedBy) { }
