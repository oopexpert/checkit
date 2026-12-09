package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.QualityElementTypeRepositoryPort;
import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.checkit.domain.CheckProfile;
import de.oopexpert.checkit.domain.CheckProfileName;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.ClientRole;
import de.oopexpert.checkit.domain.FieldConflictException;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.QualityElementType;
import de.oopexpert.checkit.domain.QualityElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.QualityElementTypeName;
import de.oopexpert.checkit.domain.ValidationException;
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
