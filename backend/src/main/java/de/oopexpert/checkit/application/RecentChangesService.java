package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.RecentChangesPort;
import de.oopexpert.checkit.domain.client.RecentChange;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.identity.PasswordChangeRequiredException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

@Injectable
public class RecentChangesService {
    private static final int LIMIT = 5;
    private static final Comparator<RecentChange> ORDER = Comparator
            .comparing(RecentChange::updatedAt).reversed()
            .thenComparing(RecentChange::createdAt, Comparator.reverseOrder())
            .thenComparing(RecentChange::kind)
            .thenComparingLong(RecentChange::objectId);

    private final AuthenticationPort authentication;
    private final ClientAccessPort access;
    private final RecentChangesPort recentChanges;

    public RecentChangesService(AuthenticationPort authentication, ClientAccessPort access,
            RecentChangesPort recentChanges) {
        this.authentication = authentication;
        this.access = access;
        this.recentChanges = recentChanges;
    }

    public List<RecentChangeView> list() {
        var current = authentication.currentUser();
        if (current.passwordChangeRequired()) throw new PasswordChangeRequiredException();
        if (current.canManageClients()) throw new AccessDeniedException();

        Map<Long, ClientRole> roles = access.myClientRoles();
        List<Long> managerClientIds = roles.entrySet().stream()
                .filter(entry -> entry.getValue() == ClientRole.MANAGER)
                .map(Map.Entry::getKey)
                .toList();
        if (managerClientIds.isEmpty()) return List.of();

        return recentChanges.findLatest(managerClientIds).stream()
                .sorted(ORDER)
                .limit(LIMIT)
                .map(row -> new RecentChangeView(row.kind(), row.name(), row.clientName(), row.updatedAt(), row.updatedBy()))
                .toList();
    }

    public record RecentChangeView(String kind, String name, String clientName, Instant updatedAt, String updatedBy) { }
}
