package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckRepositoryPort;
import de.oopexpert.checkit.ReleaseRequiredRatingSourcePort;
import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.checkit.domain.Check;
import de.oopexpert.checkit.domain.CheckScope;
import de.oopexpert.checkit.domain.CheckState;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.ClientRole;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.RequiredRatingSource;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CheckStructureServiceTest {
    private static final UUID ID = UUID.fromString("75f047b5-337f-4fa2-b7f2-568cb3e6aed1");

    @Test
    void checksOwnerScopeBeforeReadingStructureAndHidesForeignCheck() {
        List<String> operations = new ArrayList<>();
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                operations.add("find:" + scope.owner());
                return Optional.empty();
            }
        };
        ReleaseRequiredRatingSourcePort source = new ReleaseRequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, UUID id, String owner) {
                operations.add("source");
                return emptySource();
            }
        };
        var service = new CheckStructureService(checks, source, authentication("anna"));

        assertEquals("CHECK_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.get(new ClientRef(1, "Klinik", ClientRole.INSPECTOR), ID.toString())).code());
        assertEquals(List.of("find:anna"), operations);
    }

    @Test
    void buildsNaturallySortedStructureAndCountsOnlyRequiredRatings() {
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                assertEquals(new CheckScope(1, "anna"), scope);
                return Optional.of(new Check(ID, "Standard", 3, Instant.parse("2026-12-10T12:00:00Z"), "anna", CheckState.OPEN));
            }
        };
        RequiredRatingSource snapshot = new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit("WC 10", "Sanitär"), new RequiredRatingSource.Unit("WC 2", "Sanitär"),
                        new RequiredRatingSource.Unit("Flur EG", "Flur")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", "Mülleimer", "Stück"),
                        new RequiredRatingSource.Assignment("Sanitär", "Boden", "m²"),
                        new RequiredRatingSource.Assignment("Flur", "Boden", "m²")),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", "Mülleimer", "geleert"),
                        new RequiredRatingSource.QualityElement("Sanitär", "Mülleimer", "bestückt"),
                        new RequiredRatingSource.QualityElement("Sanitär", "Boden", "trocken"),
                        new RequiredRatingSource.QualityElement("Flur", "Boden", "sauber")),
                List.of(new RequiredRatingSource.CheckElement("WC 2", "Mülleimer", new BigDecimal("2.5"))));
        ReleaseRequiredRatingSourcePort source = new ReleaseRequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, UUID id, String owner) {
                assertEquals("anna", owner);
                return snapshot;
            }
        };

        var view = new CheckStructureService(checks, source, authentication("anna"))
                .get(new ClientRef(1, "Klinik", ClientRole.INSPECTOR), ID.toString());

        assertEquals(List.of("Flur EG", "WC 2", "WC 10"), view.structure().units().stream().map(unit -> unit.name()).toList());
        assertEquals(List.of("Boden", "Mülleimer"), view.structure().units().get(1).items().stream()
                .map(item -> item.checkElementType()).toList());
        assertEquals(List.of("bestückt", "geleert"), view.structure().units().get(1).items().get(1).qualityElementTypes());
        assertEquals(new BigDecimal("2.5"), view.structure().units().get(1).items().get(1).defaultQuantity());
        assertEquals(3, view.totalUnits());
        assertEquals(5, view.totalItems());
        assertEquals(7, view.totalRatings());
        assertTrue(view.createdBy() == null);
    }

    @Test
    void managerGetsCreatorAndUnboundedScope() {
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                assertEquals(new CheckScope(1, null), scope);
                return Optional.of(new Check(ID, "Standard", 3, Instant.parse("2026-12-10T12:00:00Z"), "anna", CheckState.OPEN));
            }
        };
        var service = new CheckStructureService(checks, new ReleaseRequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, UUID id, String owner) { return emptySource(); }
        }, authentication("manager"));
        var view = service.get(new ClientRef(1, "Klinik", ClientRole.MANAGER), ID.toString());
        assertEquals("anna", view.createdBy());
        assertTrue(view.structure().units().isEmpty());
    }

    private static AuthenticationPort authentication(String username) {
        return new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser(username, false, false, false); }
        };
    }

    private static RequiredRatingSource emptySource() {
        return new RequiredRatingSource(List.of(), List.of(), List.of(), List.of());
    }
}
