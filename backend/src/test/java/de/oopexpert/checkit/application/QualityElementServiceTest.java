package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.QualityElementRepositoryPort;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.profile.CheckProfile;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.profile.QualityElement;
import de.oopexpert.checkit.domain.profile.QualityElementMatrix;
import de.oopexpert.checkit.domain.profile.QualityElementTypeName;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class QualityElementServiceTest {
    private static final ClientRef CLIENT = new ClientRef(17, "Mandant", ClientRole.MANAGER);
    private final List<String> calls = new ArrayList<>();
    private final CheckProfile profile = new CheckProfile(41, CheckProfileName.from("Profil"), 0);
    private QualityElementMatrix matrix = matrix();
    private String actor;

    @Test
    void buildsMatrixGermanSortedWithoutIdsAndCountsSelectedCells() {
        matrix = new QualityElementMatrix("Profil", List.of("Zebra", "Ähre", "apfel"), List.of(
                new QualityElementMatrix.Category("Zulu", List.of(new QualityElementMatrix.Row("Zebra", "Stück", List.of("Zebra")))),
                new QualityElementMatrix.Category("Ähre", List.of(
                        new QualityElementMatrix.Row("Zulu", null, List.of("Zebra", "Ähre")),
                        new QualityElementMatrix.Row("Ähre", "m²", List.of("apfel"))))));

        var result = service().matrix(CLIENT, "Profil");

        assertEquals(List.of("findProfile", "readMatrix"), calls);
        assertEquals(List.of("Ähre", "apfel", "Zebra"), result.qualityElementTypes());
        assertEquals(List.of("Ähre", "Zulu"), result.categories().stream().map(QualityElementMatrix.Category::name).toList());
        assertEquals(List.of("Ähre", "Zulu"), result.categories().getFirst().rows().stream()
                .map(QualityElementMatrix.Row::checkElementType).toList());
        assertEquals(List.of("Ähre", "Zebra"), result.categories().getFirst().rows().get(1).selected());
        assertEquals(List.of("profileName", "qualityElementTypes", "categories"),
                java.util.Arrays.stream(result.getClass().getRecordComponents()).map(java.lang.reflect.RecordComponent::getName).toList());
    }

    @Test
    void resolvesProfileBeforePortForMatrixCreateAndDelete() {
        var service = service();
        assertEquals("PROFILE_NOT_FOUND", assertThrows(NotFoundException.class, () -> service.matrix(CLIENT, "Fehlt")).code());
        assertEquals(List.of("findProfile"), calls);

        calls.clear();
        assertEquals("PROFILE_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.create(CLIENT, "Fehlt", "Bad", "Bad", "Bad")).code());
        assertEquals(List.of("findProfile"), calls);

        calls.clear();
        assertEquals("PROFILE_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.delete(CLIENT, "Fehlt", "Bad", "Bad", "Bad")).code());
        assertEquals(List.of("findProfile"), calls);
    }

    @Test
    void setsAndRemovesSingleCellUsingAuthenticatedAuthor() {
        var service = service();
        var created = service.create(CLIENT, "Profil", "Sanitär", "Sauberkeit", "Krümelfrei");
        assertEquals(List.of("findProfile", "create:17:41:Krümelfrei:Sanitär:Sauberkeit:manager"), calls);
        assertEquals("manager", actor);
        assertEquals("manager", created.createdBy());

        calls.clear();
        service.delete(CLIENT, "Profil", "Sanitär", "Sauberkeit", "Krümelfrei");
        assertEquals(List.of("findProfile", "delete:17:41:Sanitär:Sauberkeit:krümelfrei"), calls);
    }

    private QualityElementService service() {
        CheckProfileRepositoryPort profilePort = new CheckProfileRepositoryPort() {
            @Override public Optional<CheckProfile> findByNameKey(long clientId, String key) {
                calls.add("findProfile");
                return clientId == CLIENT.id() && profile.name().key().equals(key) ? Optional.of(profile) : Optional.empty();
            }
        };
        QualityElementRepositoryPort elementPort = new QualityElementRepositoryPort() {
            @Override public QualityElementMatrix readMatrix(long clientId, long profileId) {
                calls.add("readMatrix");
                return matrix;
            }
            @Override public QualityElement create(long clientId, long profileId, QualityElementTypeName type,
                    String category, String checkType, String author) {
                calls.add("create:" + clientId + ":" + profileId + ":" + type.value() + ":" + category + ":" + checkType + ":" + author);
                actor = author;
                return new QualityElement(category, checkType, type.value(), OffsetDateTime.parse("2026-12-09T12:00:00Z"), author);
            }
            @Override public void delete(long clientId, long profileId, String category, String checkType,
                    QualityElementTypeName type) {
                calls.add("delete:" + clientId + ":" + profileId + ":" + category + ":" + checkType + ":" + type.key());
            }
        };
        AuthenticationPort authentication = new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("manager", false, false, false); }
        };
        return new QualityElementService(profilePort, elementPort, authentication);
    }

    private static QualityElementMatrix matrix() {
        return new QualityElementMatrix("Profil", List.of("Krümelfrei"), List.of(
                new QualityElementMatrix.Category("Sanitär", List.of(new QualityElementMatrix.Row("Sauberkeit", "Stück", List.of())))));
    }
}
