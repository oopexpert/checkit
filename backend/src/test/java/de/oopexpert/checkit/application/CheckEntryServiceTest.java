package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckEntryRepositoryPort;
import de.oopexpert.checkit.CheckRepositoryPort;
import de.oopexpert.checkit.ReleaseRequiredRatingSourcePort;
import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.checkit.domain.Check;
import de.oopexpert.checkit.domain.CheckEntry;
import de.oopexpert.checkit.domain.CheckEntryKey;
import de.oopexpert.checkit.domain.CheckScope;
import de.oopexpert.checkit.domain.CheckState;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.ClientRole;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.RequiredRatingSource;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CheckEntryServiceTest {
    private static final UUID ID = UUID.fromString("75f047b5-337f-4fa2-b7f2-568cb3e6aed1");

    @Test
    void checksPermissionBeforeSearchingCheck() {
        var calls = new java.util.ArrayList<String>();
        ClientContextResolver contexts = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forMember(String name) { calls.add("permission"); throw new NotFoundException("CLIENT_NOT_FOUND"); }
        };
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) { calls.add("check"); return Optional.empty(); }
        };
        CheckEntryService service = service(contexts, checks, calls);
        assertEquals("CLIENT_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.setQuantity("fremd", ID.toString(), "WC 1", "Mülleimer", 2)).code());
        assertEquals(List.of("permission"), calls);
    }

    @Test
    void hidesForeignCheckBeforeLoadingStructureOrResolvingNames() {
        var calls = new java.util.ArrayList<String>();
        ClientContextResolver contexts = member(calls);
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) { calls.add("check"); return Optional.empty(); }
        };
        assertEquals("CHECK_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service(contexts, checks, calls).setQuantity("Klinik", ID.toString(), "WC 1", "Mülleimer", 1)).code());
        assertEquals(List.of("permission", "check"), calls);
    }

    @Test
    void rejectsCompletedCheckBeforeStructureResolution() {
        var calls = new java.util.ArrayList<String>();
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                calls.add("check");
                return Optional.of(new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.COMPLETED));
            }
        };
        var failure = assertThrows(de.oopexpert.checkit.domain.CheckCompletedException.class,
                () -> service(member(calls), checks, calls).setQuantity("Klinik", ID.toString(), "WC 1", "Mülleimer", 1));
        assertEquals("CHECK_COMPLETED", failure.getMessage());
        assertEquals(List.of("permission", "check"), calls);
    }

    private static CheckEntryService service(ClientContextResolver contexts, CheckRepositoryPort checks, List<String> calls) {
        AuthenticationPort authentication = new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser("anna", false, false, false); }
        };
        ReleaseRequiredRatingSourcePort source = new ReleaseRequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, UUID id, String owner) { calls.add("structure"); return empty(); }
        };
        CheckEntryRepositoryPort entries = new CheckEntryRepositoryPort() {
            @Override public CheckEntryKey resolve(CheckScope scope, UUID id, String unit, String item, String quality) {
                calls.add("resolve"); return new CheckEntryKey(1, 2, 3);
            }
            @Override public CheckEntry putQuantity(CheckScope scope, UUID id, long unit, long item, java.math.BigDecimal quantity) {
                calls.add("put"); return new CheckEntry(quantity, null, Map.of());
            }
        };
        return new CheckEntryService(contexts, authentication, checks, source, entries);
    }

    private static ClientContextResolver member(List<String> calls) {
        return new ClientContextResolver(null, null, null) {
            @Override public ClientRef forMember(String name) { calls.add("permission"); return new ClientRef(1, name, ClientRole.INSPECTOR); }
        };
    }

    private static RequiredRatingSource empty() {
        return new RequiredRatingSource(List.of(), List.of(), List.of(), List.of());
    }
}
