package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.CheckRepositoryPort;
import de.oopexpert.checkit.ProfileReleaseRepositoryPort;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.check.Check;
import de.oopexpert.checkit.domain.check.CheckIdInUseException;
import de.oopexpert.checkit.domain.profile.CheckProfile;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.check.CheckState;
import de.oopexpert.checkit.domain.check.CheckPutResult;
import de.oopexpert.checkit.domain.client.Client;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.check.NoRequiredRatingsException;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.release.ProfileNotReleasedException;
import de.oopexpert.checkit.domain.release.ProfileRelease;
import de.oopexpert.checkit.domain.shared.ValidationException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CheckServiceTest {
    private static final UUID ID = UUID.fromString("75f047b5-337f-4fa2-b7f2-568cb3e6aed1");

    @Test
    void checksPermissionBeforeProfileAndCheckLookup() {
        List<String> calls = new ArrayList<>();
        CheckProfileRepositoryPort profiles = new CheckProfileRepositoryPort() {
            @Override public Optional<CheckProfile> findByNameKey(long clientId, String nameKey) {
                calls.add("profile");
                return Optional.empty();
            }
        };
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                calls.add("check");
                return Optional.empty();
            }
        };
        var service = service(calls, new AuthenticatedUser("anna", false, false, false), Map.of(),
                profiles, emptyRelease(), checks);
        assertEquals("CLIENT_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.create("Klinik", ID.toString(), "Standard")).code());
        assertEquals(List.of("rights", "client"), calls, "Mitgliedschaft wird vor Profil- und Prüfungssuche geprüft");
    }

    @Test
    void createUsesCurrentReleaseAndRepeatedRequestKeepsSameCheck() {
        var repository = new MemoryChecks();
        CheckProfileRepositoryPort profiles = profileRepository();
        ProfileReleaseRepositoryPort releases = releases();
        var service = service(new ArrayList<>(), new AuthenticatedUser("anna", false, false, false),
                Map.of(1L, ClientRole.INSPECTOR), profiles, releases, repository);

        var first = service.create("Klinik", ID.toString(), "Standard");
        var repeated = service.create("Klinik", ID.toString(), "Standard");

        assertTrue(first.created());
        assertEquals(first.check(), repeated.check());
        assertFalse(repeated.created());
        assertEquals(CheckState.OPEN, first.check().state());
        assertEquals(3, first.check().releaseNumber());
        assertEquals("anna", first.check().createdBy());
        assertEquals(new CheckScope(1, "anna"), repository.lastScope);
    }

    @Test
    void conflictingOwnerOrProfileIsRejected() {
        MemoryChecks repository = new MemoryChecks();
        var service = service(new ArrayList<>(), new AuthenticatedUser("anna", false, false, false),
                Map.of(1L, ClientRole.INSPECTOR), profileRepository(), releases(), repository);
        service.create("Klinik", ID.toString(), "Standard");
        var otherOwner = service(new ArrayList<>(), new AuthenticatedUser("ben", false, false, false),
                Map.of(1L, ClientRole.INSPECTOR), profileRepository(), releases(), repository);
        assertEquals("CHECK_ID_IN_USE", assertThrows(CheckIdInUseException.class,
                () -> otherOwner.create("Klinik", ID.toString(), "Standard")).getMessage());

        CheckProfileRepositoryPort otherProfile = new CheckProfileRepositoryPort() {
            @Override public Optional<CheckProfile> findByNameKey(long clientId, String nameKey) {
                return Optional.of(new CheckProfile(11, CheckProfileName.from("Andere"), 0));
            }
        };
        var differentProfile = service(new ArrayList<>(), new AuthenticatedUser("anna", false, false, false),
                Map.of(1L, ClientRole.INSPECTOR), otherProfile, releases(), repository);
        assertEquals("CHECK_ID_IN_USE", assertThrows(CheckIdInUseException.class,
                () -> differentProfile.create("Klinik", ID.toString(), "Andere")).getMessage());
    }

    @Test
    void rejectsUnreleasedProfileAndProfileWithoutRequiredRatings() {
        var unreleased = service(new ArrayList<>(), new AuthenticatedUser("anna", false, false, false),
                Map.of(1L, ClientRole.INSPECTOR), profileRepository(), emptyRelease(), emptyChecks());
        assertThrows(ProfileNotReleasedException.class, () -> unreleased.create("Klinik", ID.toString(), "Standard"));

        var noRatings = service(new ArrayList<>(), new AuthenticatedUser("anna", false, false, false),
                Map.of(1L, ClientRole.INSPECTOR), profileRepository(), releases(false), emptyChecks());
        assertThrows(NoRequiredRatingsException.class, () -> noRatings.create("Klinik", ID.toString(), "Standard"));
    }

    @Test
    void rejectsInvalidPathAndMissingProfileWithStableCodes() {
        var service = service(new ArrayList<>(), new AuthenticatedUser("anna", false, false, false),
                Map.of(1L, ClientRole.INSPECTOR), emptyProfile(), releases(), emptyChecks());
        assertEquals("CHECK_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.create("Klinik", "not-uuid", "Standard")).code());
        assertEquals("PROFILE_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.create("Klinik", ID.toString(), "Standard")).code());
        ValidationException missing = assertThrows(ValidationException.class,
                () -> service.create("Klinik", ID.toString(), null));
        assertEquals("PROFILE_REQUIRED", missing.fieldErrors().getFirst().code());
    }

    @Test
    void inspectorListScopeIsOwnAndManagerScopeIsAll() {
        List<String> calls = new ArrayList<>();
        var inspector = service(calls, new AuthenticatedUser("anna", false, false, false), Map.of(1L, ClientRole.INSPECTOR),
                emptyProfile(), emptyRelease(), recordingChecks(calls));
        inspector.list("Klinik");
        assertTrue(calls.contains("list:1:anna"));

        calls.clear();
        var manager = service(calls, new AuthenticatedUser("manager", false, false, false), Map.of(1L, ClientRole.MANAGER),
                emptyProfile(), emptyRelease(), recordingChecks(calls));
        manager.list("Klinik");
        assertTrue(calls.contains("list:1:null"));
    }

    @Test
    void associateIsRejectedBeforeProfileOrCheckRepositoryAccess() {
        List<String> calls = new ArrayList<>();
        var associate = service(calls, new AuthenticatedUser("cora", false, false, false),
                Map.of(1L, ClientRole.ASSOCIATE), emptyProfile(), emptyRelease(), recordingChecks(calls));
        assertEquals("FORBIDDEN", assertThrows(de.oopexpert.checkit.domain.identity.AccessDeniedException.class,
                () -> associate.create("Klinik", ID.toString(), "Standard")).code());
        assertEquals(List.of("rights", "client"), calls);
    }

    private static CheckService service(List<String> calls, AuthenticatedUser user, Map<Long, ClientRole> roles,
            CheckProfileRepositoryPort profiles, ProfileReleaseRepositoryPort releases, CheckRepositoryPort checks) {
        AuthenticationPort authentication = new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return user; }
        };
        ClientRepositoryPort clients = new ClientRepositoryPort() {
            @Override public Optional<Client> findByNameKey(String key) {
                calls.add("client");
                return Optional.of(new Client(1, ClientName.rehydrate("Klinik", "klinik"), 0));
            }
        };
        ClientAccessPort access = new ClientAccessPort() {
            @Override public Map<Long, ClientRole> myClientRoles() { calls.add("rights"); return roles; }
        };
        return new CheckService(checks, profiles, releases, authentication,
                new ClientContextResolver(authentication, clients, access));
    }

    private static CheckProfileRepositoryPort profileRepository() {
        return new CheckProfileRepositoryPort() {
            @Override public Optional<CheckProfile> findByNameKey(long clientId, String nameKey) {
                return nameKey.equals("standard") ? Optional.of(new CheckProfile(10, CheckProfileName.from("Standard"), 0))
                        : Optional.empty();
            }
        };
    }
    private static CheckProfileRepositoryPort emptyProfile() {
        return new CheckProfileRepositoryPort() {
            @Override public Optional<CheckProfile> findByNameKey(long clientId, String nameKey) { return Optional.empty(); }
        };
    }
    private static ProfileReleaseRepositoryPort releases() { return releases(true); }
    private static ProfileReleaseRepositoryPort releases(boolean requiredRatings) {
        return new ProfileReleaseRepositoryPort() {
            @Override public boolean hasRequiredRatings(long clientId, long profileId) { return requiredRatings; }
            @Override public Optional<ProfileRelease> findCurrent(long clientId, long profileId) {
                return Optional.of(new ProfileRelease(3, Instant.parse("2026-12-10T12:00:00Z"), "manager"));
            }
        };
    }
    private static ProfileReleaseRepositoryPort emptyRelease() {
        return new ProfileReleaseRepositoryPort() {
            @Override public Optional<ProfileRelease> findCurrent(long clientId, long profileId) { return Optional.empty(); }
        };
    }
    private static CheckRepositoryPort emptyChecks() {
        return new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) { return Optional.empty(); }
        };
    }
    private static CheckRepositoryPort recordingChecks(List<String> calls) {
        return new CheckRepositoryPort() {
            @Override public List<Check> list(CheckScope scope) {
                calls.add("list:" + scope.clientId() + ":" + scope.owner());
                return List.of();
            }
        };
    }

    private static final class MemoryChecks extends CheckRepositoryPort {
        private CheckScope lastScope;
        private final Map<UUID, Check> records = new java.util.HashMap<>();
        @Override public Optional<Check> find(CheckScope scope, UUID id) {
            lastScope = scope;
            return Optional.ofNullable(records.get(id)).filter(check -> scope.owner() == null || scope.owner().equals(check.createdBy()));
        }
        @Override public CheckPutResult putWithStatus(CheckScope scope, UUID id, long profileId, String owner) {
            lastScope = scope;
            Check previous = records.get(id);
            if (previous != null) {
                if (!previous.createdBy().equals(owner) || profileId != 10) throw new CheckIdInUseException();
                return new CheckPutResult(previous, false);
            }
            Check created = new Check(id, "Standard", 3, Instant.parse("2026-12-10T12:00:00Z"), owner, CheckState.OPEN);
            records.put(id, created);
            return new CheckPutResult(created, true);
        }
        @Override public List<Check> list(CheckScope scope) {
            lastScope = scope;
            return List.copyOf(records.values());
        }
    }
}
