package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.RecentChangesPort;
import de.oopexpert.checkit.domain.client.RecentChange;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.client.ClientRole;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class RecentChangesServiceTest {
    private static final Instant NOW = Instant.parse("2026-12-08T12:00:00Z");

    @Test
    void sortsAcrossKindsByUpdateThenCreationAndLimitsToFive() {
        var updates = Instant.parse("2026-12-08T11:00:00Z");
        var rows = List.of(
                row("CATEGORY", 10, "oldest create", 1, updates, "a"),
                row("UNIT_UNDER_TEST", 12, "newest create", 1, updates, "b"),
                row("CHECK_ELEMENT_TYPE", 13, "later update", 1, NOW, "c"),
                row("CATEGORY", 14, "second", 2, NOW, "d"),
                row("CATEGORY", 15, "third", 2, NOW, "e"),
                row("CHECK_ELEMENT_TYPE", 16, "fourth", 2, NOW, "f"),
                row("UNIT_UNDER_TEST", 17, "fifth", 2, NOW, "g"),
                row("CATEGORY", 18, "sixth", 2, NOW, "h"));
        var repository = new RecordingRepository(rows);

        var result = service(new AuthenticatedUser("manager", false, false, false),
                Map.of(1L, ClientRole.MANAGER, 99L, ClientRole.INSPECTOR, 2L, ClientRole.MANAGER), repository,
                new ArrayList<>()).list();

        assertEquals(5, result.size());
        assertEquals(List.of("sixth", "fifth", "fourth", "third", "second"),
                result.stream().map(RecentChangesService.RecentChangeView::name).toList());
        assertEquals(java.util.Set.of(1L, 2L), java.util.Set.copyOf(repository.requestedClientIds));
        assertTrue(result.stream().allMatch(item -> item.clientName().equals("Client 1")
                || item.clientName().equals("Client 2")));
    }

    @Test
    void usesCreationTimeAndStableKindAndIdForUpdateTiesAcrossManagedClients() {
        var updated = NOW;
        var sameCreation = Instant.parse("2026-12-01T00:00:00Z");
        var rows = List.of(new RecentChange("CATEGORY", 3, 1, "older", "Client 1", updated,
                        sameCreation.minusSeconds(1), "a"),
                new RecentChange("UNIT_UNDER_TEST", 8, 2, "created later", "Client 2", updated,
                        sameCreation.plusSeconds(1), "b"),
                new RecentChange("CHECK_ELEMENT_TYPE", 7, 2, "same created Z", "Client 2", updated, sameCreation, "c"),
                new RecentChange("CHECK_ELEMENT_TYPE", 6, 2, "same created A", "Client 2", updated, sameCreation, "d"));
        var result = service(new AuthenticatedUser("manager", false, false, false),
                Map.of(1L, ClientRole.MANAGER, 2L, ClientRole.MANAGER), new RecordingRepository(rows),
                new ArrayList<>()).list();

        assertEquals(List.of("created later", "same created A", "same created Z", "older"),
                result.stream().map(RecentChangesService.RecentChangeView::name).toList());
    }

    @Test
    void inspectorOnlyGetsEmptyWithoutDatabaseLookup() {
        var repository = new RecordingRepository(List.of(row("CATEGORY", 1, "foreign", 8, NOW, "x")));
        var result = service(new AuthenticatedUser("inspector", false, false, false),
                Map.of(8L, ClientRole.INSPECTOR), repository, new ArrayList<>()).list();

        assertTrue(result.isEmpty());
        assertTrue(repository.requestedClientIds.isEmpty());
    }

    @Test
    void administratorIsRejectedBeforeRoleAndObjectLookup() {
        List<String> operations = new ArrayList<>();
        var authentication = new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() {
                operations.add("authentication");
                return new AuthenticatedUser("admin", false, true, true);
            }
        };
        var access = new ClientAccessPort() {
            @Override public Map<Long, ClientRole> myClientRoles() {
                operations.add("roles");
                return Map.of(1L, ClientRole.MANAGER);
            }
        };
        var repository = new RecentChangesPort() {
            @Override public List<RecentChange> findLatest(java.util.Collection<Long> ids) {
                operations.add("search");
                return List.of(row("CATEGORY", 1, "existing", 1, NOW, "x"));
            }
        };

        assertThrows(AccessDeniedException.class, () -> new RecentChangesService(authentication, access, repository).list());
        assertEquals(List.of("authentication"), operations);
    }

    @Test
    void restrictsRepositoryLookupToManagerClientIdsOnly() {
        var repository = new RecordingRepository(List.of(row("CATEGORY", 1, "managed", 4, NOW, "a")));

        var result = service(new AuthenticatedUser("manager", false, false, false),
                Map.of(4L, ClientRole.MANAGER, 77L, ClientRole.INSPECTOR), repository, new ArrayList<>()).list();

        assertEquals(List.of(4L), repository.requestedClientIds);
        assertEquals(List.of("managed"), result.stream().map(RecentChangesService.RecentChangeView::name).toList());
    }

    private static RecentChangesService service(AuthenticatedUser user, Map<Long, ClientRole> roles,
            RecentChangesPort repository, List<String> operations) {
        AuthenticationPort authentication = new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { operations.add("authentication"); return user; }
        };
        ClientAccessPort access = new ClientAccessPort() {
            @Override public Map<Long, ClientRole> myClientRoles() { operations.add("roles"); return roles; }
        };
        return new RecentChangesService(authentication, access, repository);
    }

    private static RecentChange row(String kind, long id, String name, long clientId, Instant updatedAt,
            String updatedBy) {
        Instant createdAt = Instant.parse("2026-12-01T00:00:00Z").plusSeconds(id);
        return new RecentChange(kind, id, clientId, name, "Client " + clientId, updatedAt, createdAt, updatedBy);
    }

    private static class RecordingRepository extends RecentChangesPort {
        private final List<RecentChange> rows;
        private List<Long> requestedClientIds = List.of();
        RecordingRepository(List<RecentChange> rows) { this.rows = rows; }
        @Override public List<RecentChange> findLatest(java.util.Collection<Long> clientIds) {
            requestedClientIds = List.copyOf(clientIds);
            return rows.stream().filter(row -> clientIds.contains(row.clientId())).toList();
        }
    }
}
