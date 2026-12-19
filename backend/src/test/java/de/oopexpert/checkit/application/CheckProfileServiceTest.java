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
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.profile.CheckProfile;
import de.oopexpert.checkit.domain.profile.CheckProfileAlreadyExistsException;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.Client;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.identity.PasswordChangeRequiredException;
import de.oopexpert.checkit.domain.release.ProfileRelease;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class CheckProfileServiceTest {
    private static final ClientRef FIRST = new ClientRef(1, "Klinik Nord", ClientRole.MANAGER);
    private static final ClientRef SECOND = new ClientRef(2, "Büro", ClientRole.MANAGER);
    private final Map<Long, List<CheckProfile>> saved = new HashMap<>();
    private final List<String> calls = new ArrayList<>();

    @Test void validatesThenFindsDuplicateThenCreatesWithinClientWithActor() {
        var service = service();
        service.create(FIRST, " Standard ");
        assertEquals(List.of("findByNameKey:1:standard", "create:1:manager"), calls);
        calls.clear();
        assertEquals(List.of(), service.list(SECOND));
        assertEquals(List.of("findAllByClient:2"), calls);
        calls.clear();
        var duplicate = assertThrows(FieldConflictException.class, () -> service.create(FIRST, "STANDARD"));
        assertEquals("PROFILE_ALREADY_EXISTS", duplicate.code());
        assertEquals("NAME_TAKEN", duplicate.fieldErrors().getFirst().code());
        assertEquals(List.of("findByNameKey:1:standard"), calls);
        calls.clear();
        service.create(SECOND, "Standard");
        assertEquals(List.of("findByNameKey:2:standard", "create:2:manager"), calls);
    }

    @Test void validatesNameCodesBeforeRepositoryAccess() {
        var service = service();
        assertNameCode(service, "  ", "NAME_REQUIRED");
        assertNameCode(service, "x".repeat(101), "NAME_TOO_LONG");
        assertNameCode(service, "Bad/Name", "NAME_INVALID");
        assertNameCode(service, "new", "NAME_RESERVED");
        assertEquals(List.of(), calls);
    }

    @Test void listsUsingGermanOrderAndReturnsOnlyNameAndVersion() {
        saved.put(1L, new ArrayList<>(List.of(profile(1, "Zebra"), profile(2, "Ähre"),
                profile(3, "apfel"), profile(4, "Apfel"))));
        var result = service().list(FIRST);
        assertEquals(List.of("Ähre", "apfel", "Apfel", "Zebra"), result.stream()
                .map(CheckProfileService.ProfileListView::name).toList());
        assertEquals(List.of(0L, 0L, 0L, 0L), result.stream().map(CheckProfileService.ProfileListView::version).toList());
        assertEquals(List.of("name", "version", "currentReleaseNumber"), java.util.Arrays.stream(
                result.getFirst().getClass().getRecordComponents()).map(java.lang.reflect.RecordComponent::getName).toList());
    }

    @Test void listForMembersChecksPermissionBeforeLookup() {
        List<String> recorder = new ArrayList<>();
        CheckProfileRepositoryPort recordingProfiles = new CheckProfileRepositoryPort() {
            @Override public List<CheckProfile> findAllByClient(long clientId) { recorder.add("findAllByClient"); return List.of(); }
        };
        ProfileReleaseRepositoryPort recordingReleases = new ProfileReleaseRepositoryPort() {
            @Override public Map<Long, ProfileRelease> findCurrentReleases(long clientId) { recorder.add("findCurrentReleases"); return Map.of(); }
        };
        var administrator = service(recordingProfiles, recordingReleases,
                contexts(new AuthenticatedUser("admin", false, false, true), Map.of(1L, ClientRole.MANAGER), recorder));
        assertThrows(AccessDeniedException.class, () -> administrator.listCheckable("Klinik Nord"));
        assertEquals(List.of(), recorder);

        var passwordChange = service(recordingProfiles, recordingReleases,
                contexts(new AuthenticatedUser("anna", true, false, false), Map.of(1L, ClientRole.INSPECTOR), recorder));
        assertThrows(PasswordChangeRequiredException.class, () -> passwordChange.listCheckable("Klinik Nord"));
        assertEquals(List.of(), recorder);

        var foreign = service(recordingProfiles, recordingReleases,
                contexts(new AuthenticatedUser("anna", false, false, false), Map.of(2L, ClientRole.INSPECTOR), recorder));
        assertEquals("CLIENT_NOT_FOUND", assertThrows(NotFoundException.class, () -> foreign.listCheckable("Klinik Nord")).code());
        assertEquals(List.of("rights", "client"), recorder, "weder Profile noch Versionen werden vor dem Recht gelesen");
    }

    @Test void inspectorGetsOnlyReleasedProfilesWithoutDraftData() {
        saved.put(1L, new ArrayList<>(List.of(profile(1, "Zebra"), profile(2, "Küche"), profile(3, "Entwurf neu"))));
        saved.put(2L, new ArrayList<>(List.of(profile(9, "Fremd"))));
        Instant released = Instant.parse("2026-12-10T12:00:00Z");
        ProfileReleaseRepositoryPort releases = new ProfileReleaseRepositoryPort() {
            @Override public Map<Long, ProfileRelease> findCurrentReleases(long clientId) {
                return clientId == 1 ? Map.of(1L, new ProfileRelease(3, released, "manager"),
                        2L, new ProfileRelease(1, released, "manager")) : Map.of(9L, new ProfileRelease(1, released, "manager"));
            }
        };
        for (ClientRole role : List.of(ClientRole.MANAGER, ClientRole.INSPECTOR)) {
            var service = service(repository(), releases, contexts(new AuthenticatedUser("anna", false, false, false),
                    Map.of(1L, role), new ArrayList<>()));
            var result = service.listCheckable("Klinik Nord");
            assertEquals(List.of(new CheckProfileService.CheckableProfileView("Küche", 1, released),
                    new CheckProfileService.CheckableProfileView("Zebra", 3, released)), result, role.name());
        }
        assertEquals(List.of("name", "releaseNumber", "releasedAt"), java.util.Arrays.stream(
                CheckProfileService.CheckableProfileView.class.getRecordComponents())
                .map(java.lang.reflect.RecordComponent::getName).toList());
    }

    @Test void associateCannotReadCheckableProfilesBeforeRepositoryAccess() {
        List<String> recorder = new ArrayList<>();
        CheckProfileRepositoryPort recordingProfiles = new CheckProfileRepositoryPort() {
            @Override public List<CheckProfile> findAllByClient(long clientId) {
                recorder.add("findAllByClient"); return List.of();
            }
        };
        ProfileReleaseRepositoryPort recordingReleases = new ProfileReleaseRepositoryPort() {
            @Override public Map<Long, ProfileRelease> findCurrentReleases(long clientId) {
                recorder.add("findCurrentReleases"); return Map.of();
            }
        };
        var service = service(recordingProfiles, recordingReleases,
                contexts(new AuthenticatedUser("cora", false, false, false),
                        Map.of(1L, ClientRole.ASSOCIATE), recorder));
        assertEquals("FORBIDDEN", assertThrows(AccessDeniedException.class,
                () -> service.listCheckable("Klinik Nord")).code());
        assertEquals(List.of("rights", "client"), recorder);
    }

    @Test void getsByTolerantLookupAndReportsMissingProfile() {
        saved.put(1L, new ArrayList<>(List.of(profile(1, "Büro & Küche"))));
        var service = service();
        var found = service.get(FIRST, "BÜRO & KÜCHE");
        assertEquals("Büro & Küche", found.name());
        assertEquals("Klinik Nord", found.clientName());
        assertEquals("PROFILE_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.get(FIRST, "not here")).code());
        assertEquals(List.of("findByNameKey:1:büro & küche", "findByNameKey:1:not here"), calls);
    }

    @Test void repositoryUniqueRaceUsesSameConflict() {
        AtomicInteger createAttempts = new AtomicInteger();
        CheckProfileRepositoryPort repository = new CheckProfileRepositoryPort() {
            @Override public Optional<CheckProfile> findByNameKey(long clientId, String key) { return Optional.empty(); }
            @Override public CheckProfile create(long clientId, CheckProfileName name, String actor) {
                createAttempts.incrementAndGet();
                throw new CheckProfileAlreadyExistsException();
            }
        };
        var service = service(repository);
        var conflict = assertThrows(FieldConflictException.class, () -> service.create(FIRST, "Name"));
        assertEquals("PROFILE_ALREADY_EXISTS", conflict.code());
        assertEquals("NAME_TAKEN", conflict.fieldErrors().getFirst().code());
        assertEquals(1, createAttempts.get());
    }

    @Test void findsAndRenamesWithinSchemaAllowsCaseChangeNoOpAndRejectsOtherNameOrStaleVersion() {
        saved.put(1L, new ArrayList<>(List.of(profile(1, "Standard"), profile(2, "Küche"))));
        var service = service();
        ValidationException invalidName = assertThrows(ValidationException.class,
                () -> service.rename(FIRST, "Missing", "bad/name", 0));
        assertEquals("NAME_INVALID", invalidName.fieldErrors().getFirst().code());
        assertEquals(List.of(), calls);
        assertEquals("PROFILE_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.rename(FIRST, "standard", "Neu", 0)).code());
        assertEquals(List.of("findByNameKey:1:standard"), calls);
        calls.clear();
        var changed = service.rename(FIRST, "Standard", "STANDARD", 0);
        assertEquals(new CheckProfileService.CheckProfileView("STANDARD", 1), changed);
        assertEquals(List.of("findByNameKey:1:standard", "findByNameKey:1:standard", "rename:1:1:manager:0"), calls);

        calls.clear();
        assertEquals(changed, service.rename(FIRST, "STANDARD", "STANDARD", 0));
        assertEquals(List.of("findByNameKey:1:standard"), calls);

        calls.clear();
        var duplicate = assertThrows(FieldConflictException.class, () -> service.rename(FIRST, "STANDARD", "KÜCHE", 1));
        assertEquals("PROFILE_ALREADY_EXISTS", duplicate.code());
        assertEquals("NAME_TAKEN", duplicate.fieldErrors().getFirst().code());
        assertEquals(List.of("findByNameKey:1:standard", "findByNameKey:1:küche"), calls);

        calls.clear();
        assertThrows(VersionConflictException.class, () -> service.rename(FIRST, "STANDARD", "Neu", 0));
        assertEquals(List.of("findByNameKey:1:standard"), calls);

        calls.clear();
        assertEquals("PROFILE_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.rename(SECOND, "Standard", "Neu", 0)).code());
        assertEquals(List.of("findByNameKey:2:standard"), calls);
    }

    @Test void renameKeepsSchema() {
        saved.put(1L, new ArrayList<>(List.of(profile(1, "Standard"))));
        CheckProfileService service = service();
        assertEquals("Renamed", service.rename(FIRST, "Standard", "Renamed", 0).name());
        assertEquals(List.of("findByNameKey:1:standard", "findByNameKey:1:renamed", "rename:1:1:manager:0"), calls);
        assertEquals(List.of("Renamed"), service.list(FIRST).stream().map(CheckProfileService.ProfileListView::name).toList());
        assertEquals(List.of("findByNameKey:1:standard", "findByNameKey:1:renamed", "rename:1:1:manager:0",
                "findAllByClient:1"), calls);
    }

    @Test void deletionLooksUpTheProfileThenDeletesExactlyOnce() {
        saved.put(1L, new ArrayList<>(List.of(profile(1, "Standard"))));
        CheckProfileRepositoryPort repository = recordingDeletionRepository();
        var service = service(repository);

        service.delete(FIRST, "Standard");
        assertEquals(List.of("findByNameKey:1:standard", "deleteWithQualityData:1:1"), calls);

        calls.clear();
        assertEquals("PROFILE_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.delete(SECOND, "Standard")).code());
        assertEquals(List.of("findByNameKey:2:standard"), calls);
    }

    @Test void deletionOfReleasedProfileIsRefusedBeforeAnyWrite() {
        var releaseRepository = new de.oopexpert.checkit.FakeProfileReleaseRepository();
        var clients = new de.oopexpert.checkit.FakeClientRepository(releaseRepository);
        clients.create("Klinik Nord", "klinik nord", "manager");
        var qualityTypes = new de.oopexpert.checkit.FakeQualityElementTypeRepository();
        var profileRepository = new de.oopexpert.checkit.FakeCheckProfileRepository(qualityTypes,
                new de.oopexpert.checkit.FakeQualityElementRepository(), clients, releaseRepository);
        profileRepository.create(1, "Standard", "manager");
        profileRepository.create(1, "Other", "manager");
        releaseRepository.setCurrent(1, 1, 99, new de.oopexpert.checkit.domain.release.ProfileRelease(1,
                java.time.Instant.parse("2026-12-10T12:00:00Z"), "manager"));
        var service = service(profileRepository);

        assertThrows(de.oopexpert.checkit.domain.release.ProfileReleasedException.class, () -> service.delete(FIRST, "Standard"));

        assertTrue(profileRepository.findByNameKey(1, "standard").isPresent(), "Pruefprofil bleibt");
        assertEquals(1, releaseRepository.findCurrentNumbers(1).get(1L), "Version bleibt");
        assertTrue(releaseRepository.schemaReleaseExists(1, 99), "Schema-Stand bleibt");
        service.delete(FIRST, "Other");
        assertTrue(profileRepository.findByNameKey(1, "other").isEmpty(), "nie freigegebenes Profil bleibt loeschbar");
    }

    private CheckProfileRepositoryPort recordingDeletionRepository() {
        CheckProfileRepositoryPort delegate = repository();
        return new CheckProfileRepositoryPort() {
            @Override public Optional<CheckProfile> findByNameKey(long clientId, String key) {
                return delegate.findByNameKey(clientId, key);
            }
            @Override public void deleteWithQualityData(long clientId, long profileId) {
                calls.add("deleteWithQualityData:" + clientId + ":" + profileId);
            }
        };
    }

    private void assertNameCode(CheckProfileService service, String rawName, String expected) {
        ValidationException failure = assertThrows(ValidationException.class, () -> service.create(FIRST, rawName));
        assertEquals(expected, failure.fieldErrors().getFirst().code());
        assertEquals("name", failure.fieldErrors().getFirst().field());
    }

    private CheckProfileService service() { return service(repository()); }

    private CheckProfileService service(CheckProfileRepositoryPort repository) {
        return service(repository, new ProfileReleaseRepositoryPort() {
            @Override public Map<Long, Integer> findCurrentNumbers(long clientId) { return Map.of(); }
        }, contexts(new AuthenticatedUser("manager", false, false, false), Map.of(1L, ClientRole.MANAGER), new ArrayList<>()));
    }

    private CheckProfileService service(CheckProfileRepositoryPort repository, ProfileReleaseRepositoryPort releases,
            ClientContextResolver contexts) {
        return new CheckProfileService(repository, authentication(), releases, contexts);
    }

    private static AuthenticationPort authentication() {
        return new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); }
        };
    }

    private static ClientContextResolver contexts(AuthenticatedUser user, Map<Long, ClientRole> roles, List<String> recorder) {
        AuthenticationPort authentication = new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return user; }
        };
        ClientRepositoryPort clients = new ClientRepositoryPort() {
            @Override public Optional<Client> findByNameKey(String key) {
                recorder.add("client");
                return Optional.of(new Client(1, ClientName.rehydrate("Klinik Nord", "klinik nord"), 0));
            }
        };
        ClientAccessPort access = new ClientAccessPort() {
            @Override public Map<Long, ClientRole> myClientRoles() { recorder.add("rights"); return roles; }
        };
        return new ClientContextResolver(authentication, clients, access);
    }

    private CheckProfileRepositoryPort repository() {
        return new CheckProfileRepositoryPort() {
            @Override public Optional<CheckProfile> findByNameKey(long clientId, String key) {
                calls.add("findByNameKey:" + clientId + ":" + key);
                return saved.getOrDefault(clientId, List.of()).stream()
                        .filter(profile -> profile.name().key().equals(key)).findFirst();
            }
            @Override public List<CheckProfile> findAllByClient(long clientId) {
                calls.add("findAllByClient:" + clientId);
                return List.copyOf(saved.getOrDefault(clientId, List.of()));
            }
            @Override public CheckProfile create(long clientId, CheckProfileName name, String actor) {
                calls.add("create:" + clientId + ":" + actor);
                CheckProfile created = new CheckProfile(saved.getOrDefault(clientId, List.of()).size() + 1L, name, 0);
                saved.computeIfAbsent(clientId, ignored -> new ArrayList<>()).add(created);
                return created;
            }
            @Override public CheckProfile rename(long clientId, long profileId, CheckProfileName name, String actor, long expectedVersion) {
                calls.add("rename:" + clientId + ":" + profileId + ":" + actor + ":" + expectedVersion);
                List<CheckProfile> clientProfiles = saved.getOrDefault(clientId, List.of());
                int index = -1;
                for (int candidate = 0; candidate < clientProfiles.size(); candidate++) {
                    if (clientProfiles.get(candidate).id() == profileId) { index = candidate; break; }
                }
                if (index < 0) throw new NotFoundException("PROFILE_NOT_FOUND");
                CheckProfile current = clientProfiles.get(index);
                if (current.version() != expectedVersion) throw new VersionConflictException();
                CheckProfile updated = new CheckProfile(profileId, name, current.version() + 1);
                clientProfiles.set(index, updated);
                return updated;
            }
        };
    }

    private static CheckProfile profile(long id, String name) { return new CheckProfile(id, CheckProfileName.from(name), 0); }
}
