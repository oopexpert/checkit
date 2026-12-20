package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.CheckRepositoryPort;
import de.oopexpert.checkit.ProfileReleaseRepositoryPort;
import de.oopexpert.checkit.domain.check.Check;
import de.oopexpert.checkit.domain.check.CheckPutResult;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.UUID;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class CheckService {
    private final CheckRepositoryPort checks;
    private final CheckProfileRepositoryPort profiles;
    private final ProfileReleaseRepositoryPort releases;
    private final AuthenticationPort authentication;
    private final ClientContextResolver contexts;

    public CheckService(CheckRepositoryPort checks, CheckProfileRepositoryPort profiles, ProfileReleaseRepositoryPort releases,
            AuthenticationPort authentication, ClientContextResolver contexts) {
        this.checks = checks;
        this.profiles = profiles;
        this.releases = releases;
        this.authentication = authentication;
        this.contexts = contexts;
    }

    public CreateResult create(String clientName, String rawCheckId, String profileName) {
        ClientRef client = contexts.forInspector(clientName);
        return create(client, rawCheckId, profileName);
    }

    public ClientRef authorizeInspector(String clientName) {
        return contexts.forInspector(clientName);
    }

    public UUID parseCheckId(String rawCheckId) {
        return parseUuid(rawCheckId);
    }

    public CreateResult create(ClientRef client, String rawCheckId, String profileName) {
        UUID checkId = parseCheckId(rawCheckId);
        String actor = authentication.currentUser().username();
        CheckScope scope = scope(client, actor);
        if (profileName == null || profileName.isBlank()) {
            throw new ValidationException(List.of(new FieldError("profile", ErrorCodes.PROFILE_REQUIRED)));
        }
        long profileId = profiles.findByNameKey(client.id(), CheckProfileName.lookupKey(profileName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND)).id();
        if (checks.find(scope, checkId).isPresent()) {
            CheckPutResult retry = checks.putWithStatus(scope, checkId, profileId, actor);
            return new CreateResult(retry.check(), retry.created());
        }
        if (releases.findCurrent(client.id(), profileId).isEmpty()) {
            throw new de.oopexpert.checkit.domain.release.ProfileNotReleasedException();
        }
        if (!releases.hasRequiredRatings(client.id(), profileId)) {
            throw new de.oopexpert.checkit.domain.check.NoRequiredRatingsException();
        }
        CheckPutResult result = checks.putWithStatus(scope, checkId, profileId, actor);
        return new CreateResult(result.check(), result.created());
    }

    public List<Check> list(String clientName) {
        ClientRef client = contexts.forInspector(clientName);
        return list(client);
    }

    public List<Check> list(ClientRef client) {
        return checks.list(scope(client, authentication.currentUser().username()));
    }

    private static CheckScope scope(ClientRef client, String username) {
        return new CheckScope(client.id(), client.role() == ClientRole.MANAGER ? null : username);
    }

    private static UUID parseUuid(String rawCheckId) {
        try {
            UUID parsed = UUID.fromString(rawCheckId);
            if (!parsed.toString().equalsIgnoreCase(rawCheckId)) throw new IllegalArgumentException("non-canonical UUID");
            return parsed;
        } catch (IllegalArgumentException | NullPointerException invalidId) {
            throw new NotFoundException(ErrorCodes.CHECK_NOT_FOUND);
        }
    }

    public record CreateResult(Check check, boolean created) { }
}
