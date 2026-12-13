package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.ProfileReleaseRepositoryPort;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.profile.CheckProfile;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.release.NothingToReleaseException;
import de.oopexpert.checkit.domain.release.DraftChangedException;
import de.oopexpert.checkit.domain.release.ProfileReleaseStatus;
import de.oopexpert.checkit.domain.release.ProfileRelease;
import de.oopexpert.checkit.domain.release.ReleaseConflictException;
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
            @Override public ProfileReleaseStatus status(long clientId, long profileId) {
                calls.add("findCurrent"); return new ProfileReleaseStatus(null, false, false, null);
            }
        };
        ClientRepositoryPort clients = new ClientRepositoryPort() {
            @Override public Optional<de.oopexpert.checkit.domain.client.Client> findByNameKey(String key) {
                calls.add("client");
                return Optional.of(new de.oopexpert.checkit.domain.client.Client(7,
                        de.oopexpert.checkit.domain.client.ClientName.rehydrate("Klinik", "klinik"), 0));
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
            @Override public ProfileReleaseStatus status(long clientId, long profileId) {
                calls.add("current:" + clientId + ":" + profileId); return new ProfileReleaseStatus(RELEASE, false, false, null);
            }
            @Override public ProfileRelease freeze(long clientId, long profileId, String actor, String token) {
                calls.add("freeze:" + clientId + ":" + profileId + ":" + actor); return RELEASE;
            }
        });

        assertEquals(new ProfileReleaseStatus(RELEASE, false, false, null), service.current(MANAGER, "STANDARD"));
        assertEquals(RELEASE, service.release(MANAGER, "Standard", "opaque"));
        assertEquals(List.of("find:7:standard", "current:7:19", "find:7:standard", "freeze:7:19:anna"), calls);
    }

    @Test void missingProfileAndFailedOrRepeatedReleaseHaveNoWriteEffect() {
        List<String> calls = new ArrayList<>();
        var missing = service(calls, null, new ProfileReleaseRepositoryPort() {
            @Override public ProfileRelease freeze(long clientId, long profileId, String actor, String token) {
                calls.add("freeze"); return RELEASE;
            }
        });
        assertEquals("PROFILE_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> missing.release(MANAGER, "Missing", "token")).code());
        assertEquals(List.of("find:7:missing"), calls);

        calls.clear();
        var repositoryFailure = new ProfileReleaseRepositoryPort() {
            @Override public ProfileRelease freeze(long clientId, long profileId, String actor, String token) {
                calls.add("freeze"); throw new ReleaseConflictException();
            }
        };
        var conflicted = service(calls, profile(19, "Standard"), repositoryFailure);
        assertThrows(ReleaseConflictException.class, () -> conflicted.release(MANAGER, "Standard", "token"));
        assertEquals(List.of("find:7:standard", "freeze"), calls);

        calls.clear();
        var alreadyReleased = new ProfileReleaseRepositoryPort() {
            @Override public ProfileRelease freeze(long clientId, long profileId, String actor, String token) {
                calls.add("freeze"); throw new NothingToReleaseException();
            }
        };
        assertThrows(NothingToReleaseException.class,
                () -> service(calls, profile(19, "Standard"), alreadyReleased).release(MANAGER, "Standard", "token"));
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
            @Override public ProfileReleaseStatus status(long clientId, long profileId) {
                calls.add("current:" + profileId); return new ProfileReleaseStatus(RELEASE, false, false, null);
            }
        };
        var service = new ProfileReleaseService(profiles, releases, authentication(), contexts(true, new ArrayList<>()));
        assertEquals(new ProfileReleaseStatus(RELEASE, false, false, null), service.current(MANAGER, "Basis"));
        assertEquals(List.of("find:basis", "current:19"), calls);
    }

    @Test void missingTokenIsRejectedAfterProfileLookupWithoutRepositoryEffects() {
        List<String> calls = new ArrayList<>();
        var service = service(calls, profile(19, "Standard"), new ProfileReleaseRepositoryPort() { });
        var failure = assertThrows(de.oopexpert.checkit.domain.shared.ValidationException.class,
                () -> service.release(MANAGER, "Standard", " "));
        assertEquals("VALIDATION_FAILED", failure.code());
        assertEquals(List.of("find:7:standard"), calls);
        assertEquals("CHANGE_TOKEN_REQUIRED", failure.fieldErrors().get(0).code());
        assertEquals("changeToken", failure.fieldErrors().get(0).field());
    }

    @Test void changedDraftSinceViewIsRefusedWithDraftChanged() {
        var repository = new de.oopexpert.checkit.FakeProfileReleaseRepository();
        repository.setDraft(7, 19, "schema-a", "profile-a", "Standard");
        String viewedToken = repository.status(7, 19).changeToken();
        repository.setDraft(7, 19, "schema-b", "profile-a", "Standard");
        List<String> calls = new ArrayList<>();
        var service = service(calls, profile(19, "Standard"), repository);
        assertThrows(DraftChangedException.class, () -> service.release(MANAGER, "Standard", viewedToken),
                "keine Version darf für den inzwischen geänderten Stand entstehen");
        assertTrue(repository.findCurrentNumbers(7).isEmpty());
    }

    @Test void releaseWithoutChangeIsRefusedBeforeAnyWrite() {
        var repository = new de.oopexpert.checkit.FakeProfileReleaseRepository();
        repository.setDraft(7, 19, "schema-a", "profile-a", "Standard");
        String token = repository.status(7, 19).changeToken();
        repository.freeze(7, 19, "anna", token);
        repository.setDraft(7, 19, "schema-a", "profile-a", "Standard");
        int writes = repository.calls().stream().mapToInt(call -> call.startsWith("freeze:") ? 1 : 0).sum();
        assertThrows(NothingToReleaseException.class, () -> repository.freeze(7, 19, "anna", "stale"));
        assertEquals(writes + 1, repository.calls().stream().mapToInt(call -> call.startsWith("freeze:") ? 1 : 0).sum());
        assertEquals(1, repository.findCurrentNumbers(7).get(19L));
    }

    @Test void reportsSchemaAndProfileChangesSeparatelyAndRevertedChangeCountsAsUnchanged() {
        var repository = new de.oopexpert.checkit.FakeProfileReleaseRepository();
        repository.setDraft(7, 19, "schema-a", "profile-a", "Standard");
        repository.freeze(7, 19, "anna", repository.status(7, 19).changeToken());
        repository.setDraft(7, 19, "schema-b", "profile-a", "Standard");
        assertEquals(new ProfileReleaseStatus(RELEASE, true, false,
                repository.status(7, 19).changeToken()), repository.status(7, 19));
        repository.setDraft(7, 19, "schema-a", "profile-b", "Renamed");
        var renamed = repository.status(7, 19);
        assertFalse(renamed.schemaChanged());
        assertTrue(renamed.profileChanged());
        repository.setDraft(7, 19, "schema-a", "profile-a", "Standard");
        var reverted = repository.status(7, 19);
        assertFalse(reverted.schemaChanged());
        assertFalse(reverted.profileChanged());
        assertEquals(null, reverted.changeToken());
    }

    @Test void nextReleaseGetsNextNumberAndKeepsPreviousUntouched() {
        var repository = new de.oopexpert.checkit.FakeProfileReleaseRepository();
        repository.setDraft(7, 19, "a", "one", "Standard");
        ProfileRelease first = repository.freeze(7, 19, "anna", repository.status(7, 19).changeToken());
        repository.setDraft(7, 19, "a", "two", "Standard");
        ProfileRelease second = repository.freeze(7, 19, "anna", repository.status(7, 19).changeToken());
        assertEquals(1, first.releaseNumber());
        assertEquals(2, second.releaseNumber());
        assertEquals(2, repository.findCurrentNumbers(7).get(19L));
    }

    @Test void unchangedSchemaStateIsReusedForSecondProfile() {
        var repository = new de.oopexpert.checkit.FakeProfileReleaseRepository();
        repository.setDraft(7, 19, "same-schema", "profile-one", "Standard");
        repository.freeze(7, 19, "anna", repository.status(7, 19).changeToken());
        repository.setDraft(7, 20, "same-schema", "profile-two", "Other");
        repository.freeze(7, 20, "anna", repository.status(7, 20).changeToken());
        assertEquals(1, repository.findCurrentNumbers(7).get(19L));
        assertEquals(1, repository.findCurrentNumbers(7).get(20L));
        assertEquals(1, repository.schemaReleaseCount(7));
    }

    @Test void schemaReleaseIsReusedForAbaDraft() {
        var repository = new de.oopexpert.checkit.FakeProfileReleaseRepository();
        repository.setDraft(7, 19, "schema-a", "profile-a", "Standard");
        repository.freeze(7, 19, "anna", repository.status(7, 19).changeToken());
        repository.setDraft(7, 19, "schema-b", "profile-b", "Standard");
        repository.freeze(7, 19, "anna", repository.status(7, 19).changeToken());
        repository.setDraft(7, 19, "schema-a", "profile-c", "Standard");
        repository.freeze(7, 19, "anna", repository.status(7, 19).changeToken());
        assertEquals(2, repository.schemaReleaseCount(7));
        assertEquals(3, repository.findCurrentNumbers(7).get(19L));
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
            @Override public Optional<de.oopexpert.checkit.domain.client.Client> findByNameKey(String key) {
                calls.add("client");
                return Optional.of(new de.oopexpert.checkit.domain.client.Client(7,
                        de.oopexpert.checkit.domain.client.ClientName.rehydrate("Klinik", "klinik"), 0));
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
