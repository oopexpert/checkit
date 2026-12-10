package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.ProfileReleaseRepositoryPort;
import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.checkit.domain.CheckProfile;
import de.oopexpert.checkit.domain.CheckProfileName;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.ClientRole;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.NothingToReleaseException;
import de.oopexpert.checkit.domain.ProfileRelease;
import de.oopexpert.checkit.domain.ReleaseConflictException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class ProfileReleaseServiceTest {
    private static final ClientRef MANAGER = new ClientRef(7, "Klinik", ClientRole.MANAGER);
    private static final ProfileRelease RELEASE = new ProfileRelease(1, Instant.parse("2026-12-10T12:00:00Z"), "anna");

    @Test void checksPermissionBeforeProfileLookup() {
        List<String> calls = new ArrayList<>();
        CheckProfileRepositoryPort profiles = new CheckProfileRepositoryPort() {
            @Override public Optional<CheckProfile> findByNameKey(long clientId, String nameKey) {
                calls.add("findByNameKey"); return Optional.empty();
            }
        };
        ProfileReleaseRepositoryPort releases = new ProfileReleaseRepositoryPort() {
            @Override public Optional<ProfileRelease> findCurrent(long clientId, long profileId) {
                calls.add("findCurrent"); return Optional.empty();
            }
        };
        ClientRepositoryPort clients = new ClientRepositoryPort() {
            @Override public Optional<de.oopexpert.checkit.domain.Client> findByNameKey(String key) {
                calls.add("client");
                return Optional.of(new de.oopexpert.checkit.domain.Client(7,
                        de.oopexpert.checkit.domain.ClientName.rehydrate("Klinik", "klinik"), 0));
            }
        };
        ClientAccessPort access = new ClientAccessPort() {
            @Override public Map<Long, ClientRole> myClientRoles() { calls.add("rights"); return Map.of(); }
        };
        var contexts = new ClientContextResolver(authentication(), clients, access);
        assertEquals("CLIENT_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> new ProfileReleaseService(profiles, releases, authentication(), contexts).current(MANAGER, "Standard")).code());
        assertEquals(List.of("rights", "client"), calls);
    }

    @Test void resolvesNameToIdForCurrentAndReleaseAndUsesActorName() {
        List<String> calls = new ArrayList<>();
        var service = service(calls, profile(19, "Standard"), new ProfileReleaseRepositoryPort() {
            @Override public Optional<ProfileRelease> findCurrent(long clientId, long profileId) {
                calls.add("current:" + clientId + ":" + profileId); return Optional.of(RELEASE);
            }
            @Override public ProfileRelease freeze(long clientId, long profileId, String actor) {
                calls.add("freeze:" + clientId + ":" + profileId + ":" + actor); return RELEASE;
            }
        });

        assertEquals(Optional.of(RELEASE), service.current(MANAGER, "STANDARD"));
        assertEquals(RELEASE, service.release(MANAGER, "Standard"));
        assertEquals(List.of("find:7:standard", "current:7:19", "find:7:standard", "freeze:7:19:anna"), calls);
    }

    @Test void missingProfileAndFailedOrRepeatedReleaseHaveNoWriteEffect() {
        List<String> calls = new ArrayList<>();
        var missing = service(calls, null, new ProfileReleaseRepositoryPort() {
            @Override public ProfileRelease freeze(long clientId, long profileId, String actor) {
                calls.add("freeze"); return RELEASE;
            }
        });
        assertEquals("PROFILE_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> missing.release(MANAGER, "Missing")).code());
        assertEquals(List.of("find:7:missing"), calls);

        calls.clear();
        var repositoryFailure = new ProfileReleaseRepositoryPort() {
            @Override public ProfileRelease freeze(long clientId, long profileId, String actor) {
                calls.add("freeze"); throw new ReleaseConflictException();
            }
        };
        var conflicted = service(calls, profile(19, "Standard"), repositoryFailure);
        assertThrows(ReleaseConflictException.class, () -> conflicted.release(MANAGER, "Standard"));
        assertEquals(List.of("find:7:standard", "freeze"), calls);

        calls.clear();
        var alreadyReleased = new ProfileReleaseRepositoryPort() {
            @Override public ProfileRelease freeze(long clientId, long profileId, String actor) {
                calls.add("freeze"); throw new NothingToReleaseException();
            }
        };
        assertThrows(NothingToReleaseException.class,
                () -> service(calls, profile(19, "Standard"), alreadyReleased).release(MANAGER, "Standard"));
        assertEquals(List.of("find:7:standard", "freeze"), calls);
    }

    @Test void renameDoesNotChangeReleaseLookupKey() {
        List<String> calls = new ArrayList<>();
        CheckProfileRepositoryPort profiles = new CheckProfileRepositoryPort() {
            @Override public Optional<CheckProfile> findByNameKey(long clientId, String nameKey) {
                calls.add("find:" + nameKey);
                return Optional.of(profile(19, nameKey.equals("basis") ? "Basis" : "Standard"));
            }
        };
        ProfileReleaseRepositoryPort releases = new ProfileReleaseRepositoryPort() {
            @Override public Optional<ProfileRelease> findCurrent(long clientId, long profileId) {
                calls.add("current:" + profileId); return Optional.of(RELEASE);
            }
        };
        var service = new ProfileReleaseService(profiles, releases, authentication(), contexts(true, new ArrayList<>()));
        assertEquals(Optional.of(RELEASE), service.current(MANAGER, "Basis"));
        assertEquals(List.of("find:basis", "current:19"), calls);
    }

    private static ProfileReleaseService service(List<String> calls, CheckProfile profile, ProfileReleaseRepositoryPort releases) {
        CheckProfileRepositoryPort profiles = new CheckProfileRepositoryPort() {
            @Override public Optional<CheckProfile> findByNameKey(long clientId, String nameKey) {
                calls.add("find:" + clientId + ":" + nameKey);
                return profile == null ? Optional.empty() : Optional.of(profile);
            }
        };
        return new ProfileReleaseService(profiles, releases, authentication(), contexts(true, new ArrayList<>()));
    }

    private static ClientContextResolver contexts(boolean allowed, List<String> calls) {
        ClientRepositoryPort clients = new ClientRepositoryPort() {
            @Override public Optional<de.oopexpert.checkit.domain.Client> findByNameKey(String key) {
                calls.add("client");
                return Optional.of(new de.oopexpert.checkit.domain.Client(7,
                        de.oopexpert.checkit.domain.ClientName.rehydrate("Klinik", "klinik"), 0));
            }
        };
        ClientAccessPort access = new ClientAccessPort() {
            @Override public Map<Long, ClientRole> myClientRoles() {
                calls.add("rights");
                return allowed ? Map.of(7L, ClientRole.MANAGER) : Map.of();
            }
        };
        return new ClientContextResolver(authentication(), clients, access);
    }

    private static CheckProfile profile(long id, String name) { return new CheckProfile(id, CheckProfileName.from(name), 0); }
    private static AuthenticationPort authentication() {
        return new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("anna", false, false, false); }
        };
    }
}
