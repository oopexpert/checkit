package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckRepositoryPort;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.UUID;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class CheckLifecycleService {
    private final ClientContextResolver contexts;
    private final AuthenticationPort authentication;
    private final CheckRepositoryPort checks;
    private final CheckEntryService entries;

    public CheckLifecycleService(ClientContextResolver contexts, AuthenticationPort authentication,
            CheckRepositoryPort checks, CheckEntryService entries) {
        this.contexts = contexts;
        this.authentication = authentication;
        this.checks = checks;
        this.entries = entries;
    }

    public CheckEntryService.View complete(String clientName, String rawCheckId) {
        ClientRef client = contexts.forInspector(clientName);
        UUID checkId = parseCheckId(rawCheckId);
        String actor = authentication.currentUser().username();
        CheckScope scope = new CheckScope(client.id(), client.role() == ClientRole.MANAGER ? null : actor);
        checks.complete(scope, checkId);
        return entries.get(clientName, rawCheckId);
    }

    public CheckEntryService.View reopen(String clientName, String rawCheckId) {
        ClientRef client = contexts.forManager(clientName);
        if (client.role() != ClientRole.MANAGER) throw new AccessDeniedException();
        UUID checkId = parseCheckId(rawCheckId);
        checks.reopen(new CheckScope(client.id(), null), checkId);
        return entries.get(clientName, rawCheckId);
    }

    public void delete(String clientName, String rawCheckId) {
        ClientRef client = contexts.forInspector(clientName);
        UUID checkId = parseCheckId(rawCheckId);
        String actor = authentication.currentUser().username();
        boolean manager = client.role() == ClientRole.MANAGER;
        checks.delete(new CheckScope(client.id(), manager ? null : actor), checkId, manager);
    }

    private static UUID parseCheckId(String rawCheckId) {
        try {
            UUID id = UUID.fromString(rawCheckId);
            if (!id.toString().equalsIgnoreCase(rawCheckId)) throw new IllegalArgumentException();
            return id;
        } catch (RuntimeException invalid) {
            throw new NotFoundException(ErrorCodes.CHECK_NOT_FOUND);
        }
    }
}
