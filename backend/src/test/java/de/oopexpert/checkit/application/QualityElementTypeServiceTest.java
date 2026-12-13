package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.QualityElementTypeRepositoryPort;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.profile.CheckProfile;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.FieldConflictException;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.profile.QualityElementType;
import de.oopexpert.checkit.domain.profile.QualityElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.profile.QualityElementTypeName;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class QualityElementTypeServiceTest {
    private static final ClientRef FIRST = new ClientRef(1, "Klinik Nord", ClientRole.MANAGER);
    private static final ClientRef SECOND = new ClientRef(2, "Büro", ClientRole.MANAGER);
    private final Map<Long, List<CheckProfile>> profiles = new HashMap<>();
    private final Map<Long, Map<Long, List<QualityElementType>>> saved = new HashMap<>();
    private final List<String> calls = new ArrayList<>();
    private final Map<Long, List<String>> references = new HashMap<>();
    private long nextTypeId = 1;
    private String actor;

    @Test
    void validatesNameCodes() {
        var service = service();
        assertNameCode(service, "  ", "NAME_REQUIRED");
        assertNameCode(service, "x".repeat(101), "NAME_TOO_LONG");
        assertNameCode(service, "Bad/Name", "NAME_INVALID");
        assertEquals(List.of(), calls);
    }

    @Test
    void validatesThenFindsDuplicateThenWritesAndScopesNamesToProfile() {
        seedProfile(1, 10, "Standard");
        seedProfile(1, 11, "Andere");
        var service = service();
        service.create(FIRST, "Standard", " Visible ");
        assertEquals(List.of("profile:1:standard", "duplicate:1:10:visible", "create:1:10:manager"), calls);
        assertEquals("manager", actor);

        calls.clear();
        var duplicate = assertThrows(FieldConflictException.class, () -> service.create(FIRST, "Standard", "VISIBLE"));
        assertEquals("QUALITY_ELEMENT_TYPE_ALREADY_EXISTS", duplicate.code());
        assertEquals("NAME_TAKEN", duplicate.fieldErrors().getFirst().code());
        assertEquals(List.of("profile:1:standard", "duplicate:1:10:visible"), calls);

        calls.clear();
        service.create(FIRST, "Andere", "visible");
        assertEquals(List.of("profile:1:andere", "duplicate:1:11:visible", "create:1:11:manager"), calls);

        calls.clear();
        var missing = assertThrows(NotFoundException.class, () -> service.create(FIRST, "Missing", "Name"));
        assertEquals("PROFILE_NOT_FOUND", missing.code());
        assertEquals(List.of("profile:1:missing"), calls);
    }

    @Test
    void listsTypesGermanSortedWithoutIds() {
        seedProfile(1, 10, "Standard");
        saved.put(1L, Map.of(10L, new ArrayList<>(List.of(type(100, 10, "Zebra"), type(101, 10, "Ähre"),
                type(102, 10, "apfel"), type(103, 10, "Apfel")))));
        var result = service().list(FIRST, "Standard");
        assertEquals(List.of("Ähre", "apfel", "Apfel", "Zebra"), result.stream()
                .map(QualityElementTypeService.QualityElementTypeView::name).toList());
        assertEquals(List.of(0L, 0L, 0L, 0L), result.stream()
                .map(QualityElementTypeService.QualityElementTypeView::version).toList());
        assertEquals(List.of("name", "version"), java.util.Arrays.stream(result.getFirst().getClass().getRecordComponents())
                .map(java.lang.reflect.RecordComponent::getName).toList());
    }

    @Test
    void typesBelongToExactlyOneProfile() {
        seedProfile(1, 10, "Standard");
        seedProfile(1, 11, "Andere");
        seedProfile(2, 20, "Standard");
        var service = service();
        service.create(FIRST, "Standard", "krümelfrei");
        service.create(FIRST, "Andere", "krümelfrei");
        service.create(SECOND, "Standard", "krümelfrei");

        calls.clear();
        assertEquals(List.of("krümelfrei"), service.list(FIRST, "Andere").stream()
                .map(QualityElementTypeService.QualityElementTypeView::name).toList());
        assertEquals(List.of("profile:1:andere", "list:1:11"), calls);
        calls.clear();
        assertEquals("krümelfrei", service.list(SECOND, "Standard").getFirst().name());
        assertEquals(List.of("profile:2:standard", "list:2:20"), calls);
        calls.clear();
        assertEquals("krümelfrei", service.list(FIRST, "Standard").getFirst().name());
        assertEquals(List.of("profile:1:standard", "list:1:10"), calls);
    }

    @Test
    void renamesWithinProfileAllowsCaseChangeNoOpAndRejectsOtherNameOrStaleVersion() {
        seedProfile(1, 10, "Standard"); seedProfile(1, 11, "Andere");
        saved.put(1L, new HashMap<>());
        saved.get(1L).put(10L, new ArrayList<>(List.of(type(100, 10, "krümelfrei"), type(101, 10, "sauber"))));
        saved.get(1L).put(11L, new ArrayList<>(List.of(type(102, 11, "belegt"))));
        var service = service();
        var unchanged = service.rename(FIRST, "Standard", "krümelfrei", "krümelfrei", 0);
        assertEquals(0, unchanged.version());
        assertEquals(List.of("profile:1:standard", "duplicate:1:10:krümelfrei"), calls);
        assertThrows(VersionConflictException.class, () -> service.rename(FIRST, "Standard", "krümelfrei", "Neu", 99));
        calls.clear();
        var renamed = service.rename(FIRST, "Standard", "krümelfrei", "Krümelfrei", 0);
        assertEquals("Krümelfrei", renamed.name());
        assertEquals(1, renamed.version());
        assertEquals("manager", actor);
        calls.clear();
        var duplicate = assertThrows(FieldConflictException.class, () -> service.rename(FIRST, "Standard", "Krümelfrei", "SAUBER", 1));
        assertEquals("QUALITY_ELEMENT_TYPE_ALREADY_EXISTS", duplicate.code());
        assertEquals("NAME_TAKEN", duplicate.fieldErrors().getFirst().code());
        calls.clear();
        assertEquals("belegt", service.rename(FIRST, "Standard", "Krümelfrei", "belegt", 1).name());
        calls.clear();
        var missingProfile = assertThrows(NotFoundException.class, () -> service.rename(FIRST, "Missing", "krümelfrei", "Neu", 0));
        assertEquals("PROFILE_NOT_FOUND", missingProfile.code());
        assertEquals(List.of("profile:1:missing"), calls);
        calls.clear();
        var missingType = assertThrows(NotFoundException.class, () -> service.rename(FIRST, "Standard", "missing", "Neu", 0));
        assertEquals("QUALITY_ELEMENT_TYPE_NOT_FOUND", missingType.code());
        assertEquals(List.of("profile:1:standard", "duplicate:1:10:missing"), calls);
    }

    @Test
    void blockedDeletionNamesCategoryAndTypeSortedBeforeLimitWithTotal() {
        seedProfile(1, 10, "Standard");
        saved.put(1L, new HashMap<>());
        saved.get(1L).put(10L, new ArrayList<>(List.of(type(100, 10, "Sauberkeit"))));
        references.put(100L, List.of("Zahn / Sauberkeit", "Ähre / Sauberkeit", "Flur / Sauberkeit",
                "Küche / Sauberkeit", "Bad / Sauberkeit", "Büro / Sauberkeit", "Garten / Sauberkeit",
                "Eingang / Sauberkeit", "Dach / Sauberkeit", "Hof / Sauberkeit", "WC / Sauberkeit"));
        var failure = assertThrows(de.oopexpert.checkit.domain.reference.ReferenceConflictException.class,
                () -> service().delete(FIRST, "Standard", "Sauberkeit"));
        assertEquals("QUALITY_ELEMENT_TYPE_IN_USE", failure.code());
        assertEquals(11, failure.total());
        assertEquals(List.of("Ähre / Sauberkeit", "Bad / Sauberkeit", "Büro / Sauberkeit", "Dach / Sauberkeit",
                "Eingang / Sauberkeit", "Flur / Sauberkeit", "Garten / Sauberkeit", "Hof / Sauberkeit",
                "Küche / Sauberkeit", "WC / Sauberkeit"), failure.references().stream()
                .map(de.oopexpert.checkit.domain.reference.ReferenceConflictException.Reference::name).toList());
        assertEquals(List.of("profile:1:standard", "duplicate:1:10:sauberkeit", "delete:1:10:100",
                "references:1:10:100"), calls);
    }

    private void assertNameCode(QualityElementTypeService service, String raw, String code) {
        ValidationException failure = assertThrows(ValidationException.class, () -> service.create(FIRST, "Standard", raw));
        assertEquals(code, failure.fieldErrors().getFirst().code());
        assertEquals("name", failure.fieldErrors().getFirst().field());
    }

    private QualityElementTypeService service() {
        CheckProfileRepositoryPort profilePort = new CheckProfileRepositoryPort() {
            @Override public Optional<CheckProfile> findByNameKey(long clientId, String key) {
                calls.add("profile:" + clientId + ":" + key);
                return profiles.getOrDefault(clientId, List.of()).stream()
                        .filter(profile -> profile.name().key().equals(key)).findFirst();
            }
        };
        QualityElementTypeRepositoryPort typePort = new QualityElementTypeRepositoryPort() {
            @Override public List<QualityElementType> findAllByProfile(long clientId, long profileId) {
                calls.add("list:" + clientId + ":" + profileId);
                return List.copyOf(saved.getOrDefault(clientId, Map.of()).getOrDefault(profileId, List.of()));
            }
            @Override public Optional<QualityElementType> findByNameKey(long clientId, long profileId, String key) {
                calls.add("duplicate:" + clientId + ":" + profileId + ":" + key);
                return lookup(clientId, profileId, key);
            }
            @Override public QualityElementType create(long clientId, long profileId, QualityElementTypeName name, String author) {
                calls.add("create:" + clientId + ":" + profileId + ":" + author);
                actor = author;
                if (lookup(clientId, profileId, name.key()).isPresent()) throw new QualityElementTypeAlreadyExistsException();
                QualityElementType created = new QualityElementType(nextTypeId++, profileId, name, 0);
                saved.computeIfAbsent(clientId, ignored -> new HashMap<>())
                        .computeIfAbsent(profileId, ignored -> new ArrayList<>()).add(created);
                return created;
            }
            @Override public QualityElementType rename(long clientId, long profileId, long typeId, QualityElementTypeName name,
                    String author, long expectedVersion) {
                calls.add("rename:" + clientId + ":" + profileId + ":" + author + ":" + expectedVersion);
                actor = author;
                List<QualityElementType> scoped = saved.getOrDefault(clientId, Map.of()).getOrDefault(profileId, List.of());
                for (int index = 0; index < scoped.size(); index++) {
                    QualityElementType current = scoped.get(index);
                    if (current.id() != typeId) continue;
                    if (current.version() != expectedVersion) throw new VersionConflictException();
                    QualityElementType updated = new QualityElementType(typeId, profileId, name, current.version() + 1);
                    scoped.set(index, updated);
                    return updated;
                }
                throw new NotFoundException("QUALITY_ELEMENT_TYPE_NOT_FOUND");
            }
            @Override public void delete(long clientId, long profileId, long typeId) {
                calls.add("delete:" + clientId + ":" + profileId + ":" + typeId);
                if (!references.getOrDefault(typeId, List.of()).isEmpty()) throw new de.oopexpert.checkit.domain.reference.ReferenceRestrictedException();
                List<QualityElementType> scoped = saved.getOrDefault(clientId, Map.of()).getOrDefault(profileId, List.of());
                if (!scoped.removeIf(type -> type.id() == typeId)) throw new NotFoundException("QUALITY_ELEMENT_TYPE_NOT_FOUND");
            }
            @Override public List<String> findQualityElementLabelsUsing(long clientId, long profileId, long typeId) {
                calls.add("references:" + clientId + ":" + profileId + ":" + typeId);
                return references.getOrDefault(typeId, List.of());
            }
        };
        AuthenticationPort authentication = new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); }
        };
        return new QualityElementTypeService(profilePort, typePort, authentication);
    }

    private Optional<QualityElementType> lookup(long clientId, long profileId, String key) {
        return saved.getOrDefault(clientId, Map.of()).getOrDefault(profileId, List.of()).stream()
                .filter(type -> type.name().key().equals(key)).findFirst();
    }

    private void seedProfile(long clientId, long id, String name) {
        profiles.computeIfAbsent(clientId, ignored -> new ArrayList<>()).add(new CheckProfile(id, CheckProfileName.from(name), 0));
    }

    private static QualityElementType type(long id, long profileId, String name) {
        return new QualityElementType(id, profileId, QualityElementTypeName.from(name), 0);
    }
}
