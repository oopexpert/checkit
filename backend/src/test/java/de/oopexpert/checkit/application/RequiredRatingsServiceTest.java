package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.RequiredRatingSourcePort;
import de.oopexpert.checkit.domain.profile.CheckProfile;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class RequiredRatingsServiceTest {
    private static final ClientRef CLIENT = new ClientRef(17, "Mandant", ClientRole.MANAGER);
    private final List<String> calls = new ArrayList<>();
    private RequiredRatingSource snapshot = oneRating("WC", "Sanitär");

    @Test
    void doesNotReadSourceWhenProfileIsMissing() {
        var service = service();
        assertEquals("PROFILE_NOT_FOUND", assertThrows(NotFoundException.class, () -> service.calculate(CLIENT, "Fehlt")).code());
        assertEquals(List.of("profile:17:fehlt"), calls);
    }

    @Test
    void computesOnEveryCallFromCurrentStateWithoutWriteCalls() {
        var service = service();
        var first = service.calculate(CLIENT, "Profil");
        snapshot = oneRating("WC neu", "Sanitär");
        var second = service.calculate(CLIENT, "Profil");
        assertEquals("WC", first.groups().getFirst().unitUnderTest());
        assertEquals("WC neu", second.groups().getFirst().unitUnderTest());
        assertEquals(List.of("profile:17:profil", "load:17:41", "profile:17:profil", "load:17:41"), calls);
    }

    @Test
    void sortsByUnitThenTypeThenQualityElementType() {
        snapshot = new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("zulu", "A"),
                new RequiredRatingSource.Unit("Ähre", "B")),
                List.of(new RequiredRatingSource.Assignment("A", "Zulu", null, 5),
                        new RequiredRatingSource.Assignment("A", "Ähre", "m²", 5),
                        new RequiredRatingSource.Assignment("B", "Sauberkeit", null, 5)),
                List.of(new RequiredRatingSource.QualityElement("A", "Zulu", "Zweit"),
                        new RequiredRatingSource.QualityElement("A", "Zulu", "Erst"),
                        new RequiredRatingSource.QualityElement("A", "Ähre", "Erst"),
                        new RequiredRatingSource.QualityElement("B", "Sauberkeit", "Sauber")), List.of());
        var result = service().calculate(CLIENT, "Profil");
        assertEquals(List.of("Ähre", "zulu"), result.groups().stream()
                .map(RequiredRatingsService.Group::unitUnderTest).toList());
        assertEquals(List.of("Ähre", "Zulu", "Zulu"), result.groups().get(1).ratings().stream()
                .map(RequiredRatingsService.Rating::checkElementType).toList());
        assertEquals(List.of("Erst", "Zweit"), result.groups().get(1).ratings().stream()
                .filter(rating -> rating.checkElementType().equals("Zulu"))
                .map(RequiredRatingsService.Rating::qualityElementType).toList());
        assertEquals(List.of("profile", "total", "groups", "uncoveredUnitsUnderTest"),
                java.util.Arrays.stream(result.getClass().getRecordComponents())
                        .map(java.lang.reflect.RecordComponent::getName).toList());
    }

    private RequiredRatingsService service() {
        CheckProfileRepositoryPort profiles = new CheckProfileRepositoryPort() {
            @Override public Optional<CheckProfile> findByNameKey(long clientId, String nameKey) {
                calls.add("profile:" + clientId + ":" + nameKey);
                return clientId == CLIENT.id() && nameKey.equals("profil")
                        ? Optional.of(new CheckProfile(41, CheckProfileName.from("Profil"), 0)) : Optional.empty();
            }
        };
        RequiredRatingSourcePort source = new RequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, long profileId) {
                calls.add("load:" + clientId + ":" + profileId);
                return snapshot;
            }
        };
        return new RequiredRatingsService(profiles, source);
    }

    private static RequiredRatingSource oneRating(String unitName, String category) {
        return new RequiredRatingSource(List.of(new RequiredRatingSource.Unit(unitName, category)),
                List.of(new RequiredRatingSource.Assignment(category, "Sauberkeit", null, 5)),
                List.of(new RequiredRatingSource.QualityElement(category, "Sauberkeit", "Sauber")), List.of());
    }
}
