package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckEntryRepositoryPort;
import de.oopexpert.checkit.CheckRepositoryPort;
import de.oopexpert.checkit.ReleaseRequiredRatingSourcePort;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.check.Check;
import de.oopexpert.checkit.domain.check.CheckCompletedException;
import de.oopexpert.checkit.domain.check.CheckNotCompletedException;
import de.oopexpert.checkit.domain.check.CheckEntry;
import de.oopexpert.checkit.domain.check.CheckEntryKey;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.check.CheckState;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CheckLifecycleServiceTest {
    private static final UUID ID = UUID.fromString("75f047b5-337f-4fa2-b7f2-568cb3e6aed1");

    @Test
    void checksPermissionBeforeLookupAndParsesIdAfterPermission() {
        List<String> calls = new ArrayList<>();
        ClientContextResolver denied = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forInspector(String name) { calls.add("permission"); throw new NotFoundException("CLIENT_NOT_FOUND"); }
        };
        CheckRepositoryPort repository = new CheckRepositoryPort() {
            @Override public Check complete(CheckScope scope, UUID id) { calls.add("complete"); return null; }
        };
        var service = service(denied, authentication("anna", false), repository, calls);
        assertEquals("CLIENT_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.complete("Klinik", "bad")).code());
        assertEquals(List.of("permission"), calls);
        assertEquals("CHECK_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service(member(ClientRole.INSPECTOR, calls), authentication("anna", false), repository, calls)
                        .complete("Klinik", "bad")).code());
        assertEquals(List.of("permission", "permission"), calls);
    }

    @Test
    void completesWithOrWithoutMissingRatingsAndRejectsSecondCompletion() {
        Check[] state = {new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.OPEN)};
        CheckRepositoryPort repository = new CheckRepositoryPort() {
            @Override public Check complete(CheckScope scope, UUID id) {
                assertEquals(new CheckScope(1, "anna"), scope);
                if (state[0].state() == CheckState.COMPLETED) throw new CheckCompletedException();
                state[0] = new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.COMPLETED, Instant.EPOCH);
                return state[0];
            }
            @Override public Optional<Check> find(CheckScope scope, UUID id) { return Optional.of(state[0]); }
        };
        var calls = new ArrayList<String>();
        var lifecycle = service(member(ClientRole.INSPECTOR, calls), authentication("anna", false), repository, calls);
        var completed = lifecycle.complete("Klinik", ID.toString());
        assertEquals(0, completed.summary().missing());
        assertTrue(completed.summary().missingRatings().isEmpty());
        assertEquals("CHECK_COMPLETED", assertThrows(CheckCompletedException.class,
                () -> lifecycle.complete("Klinik", ID.toString())).getMessage());

        List<RequiredRatingSource.QualityElement> ratings = new ArrayList<>();
        for (int number = 1; number <= 30; number++) {
            ratings.add(new RequiredRatingSource.QualityElement("Category", "Item", "Quality " + number));
        }
        RequiredRatingSource snapshot = new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("Unit", "Category")),
                List.of(new RequiredRatingSource.Assignment("Category", "Item", "Unit", 5)), ratings,
                List.of(new RequiredRatingSource.CheckElement("Unit", "Item", java.math.BigDecimal.ONE)));
        CheckRepositoryPort openChecks = new CheckRepositoryPort() {
            @Override public Check complete(CheckScope scope, UUID id) {
                return new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.COMPLETED, Instant.EPOCH);
            }
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                return Optional.of(new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.COMPLETED, Instant.EPOCH));
            }
        };
        var manyMissing = service(member(ClientRole.INSPECTOR, new ArrayList<>()), authentication("anna", false), openChecks,
                new ArrayList<>(), snapshot);
        assertEquals(30, manyMissing.complete("Klinik", ID.toString()).summary().missing());
        assertEquals(30, manyMissing.complete("Klinik", ID.toString()).summary().missingRatings().size());
    }

    @Test
    void inspectorCannotCompleteForeignCheck() {
        var calls = new ArrayList<String>();
        CheckRepositoryPort repository = new CheckRepositoryPort() {
            @Override public Check complete(CheckScope scope, UUID id) {
                calls.add("complete:" + scope.owner());
                if (scope.owner() == null) {
                    return new Check(ID, "Profil", 1, Instant.EPOCH, "ben", CheckState.COMPLETED, Instant.EPOCH);
                }
                throw new NotFoundException("CHECK_NOT_FOUND");
            }
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                return Optional.of(new Check(ID, "Profil", 1, Instant.EPOCH, "ben", CheckState.COMPLETED, Instant.EPOCH));
            }
        };
        var service = service(member(ClientRole.INSPECTOR, calls), authentication("anna", false), repository, calls);
        assertEquals("CHECK_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.complete("Klinik", ID.toString())).code());
        assertEquals(List.of("permission", "complete:anna"), calls);
    }

    @Test
    void administratorIsForbiddenBeforeCheckLookup() {
        var calls = new ArrayList<String>();
        ClientContextResolver admin = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forInspector(String name) { calls.add("permission"); throw new AccessDeniedException(); }
        };
        CheckRepositoryPort repository = new CheckRepositoryPort() {
            @Override public Check complete(CheckScope scope, UUID id) { calls.add("complete"); return null; }
        };
        assertEquals("FORBIDDEN", assertThrows(AccessDeniedException.class,
                () -> service(admin, authentication("security_admin", true), repository, calls)
                        .complete("Klinik", ID.toString())).code());
        assertEquals(List.of("permission"), calls);
    }

    @Test
    void reopenKeepsValuesAndClearsCompletion() {
        Check[] state = {new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.COMPLETED, Instant.parse("2026-12-10T12:00:00Z"))};
        var calls = new ArrayList<String>();
        CheckRepositoryPort repository = new CheckRepositoryPort() {
            @Override public Check reopen(CheckScope scope, UUID id) {
                assertEquals(new CheckScope(1, null), scope);
                calls.add("reopen");
                state[0] = new Check(ID, state[0].profile(), state[0].releaseNumber(), state[0].createdAt(),
                        state[0].createdBy(), CheckState.OPEN, null);
                return state[0];
            }
            @Override public Optional<Check> find(CheckScope scope, UUID id) { return Optional.of(state[0]); }
        };
        ClientContextResolver manager = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forManager(String name) {
                calls.add("permission"); return new ClientRef(1, name, ClientRole.MANAGER);
            }
            @Override public ClientRef forInspector(String name) {
                calls.add("permission"); return new ClientRef(1, name, ClientRole.MANAGER);
            }
        };
        var service = service(manager, authentication("manager", false), repository, calls);
        service.reopen("Klinik", ID.toString());
        assertEquals(CheckState.OPEN, state[0].state());
        assertEquals(null, state[0].completedAt());
        assertEquals("anna", state[0].createdBy());
        assertEquals(Instant.EPOCH, state[0].createdAt());
        assertEquals(List.of("permission", "reopen", "permission", "summary"), calls);
    }

    @Test
    void reopenOfOpenCheckIsRefused() {
        CheckRepositoryPort repository = new CheckRepositoryPort() {
            @Override public Check reopen(CheckScope scope, UUID id) { throw new CheckNotCompletedException(); }
        };
        ClientContextResolver manager = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forManager(String name) {
                return new ClientRef(1, name, ClientRole.MANAGER);
            }
        };
        var service = service(manager, authentication("manager", false), repository, new ArrayList<>());
        assertThrows(CheckNotCompletedException.class, () -> service.reopen("Klinik", ID.toString()));
    }

    @Test
    void reopenChecksManagerPermissionBeforeParsingIdOrLookingUp() {
        List<String> calls = new ArrayList<>();
        ClientContextResolver denied = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forManager(String name) { calls.add("permission"); throw new AccessDeniedException(); }
        };
        CheckRepositoryPort repository = new CheckRepositoryPort() {
            @Override public Check reopen(CheckScope scope, UUID id) { calls.add("reopen"); return null; }
        };
        assertThrows(AccessDeniedException.class, () -> service(denied, authentication("inspector", false), repository, calls)
                .reopen("Klinik", "bad"));
        assertEquals(List.of("permission"), calls);

        ClientContextResolver inspectorContext = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forManager(String name) { calls.add("permission"); throw new AccessDeniedException(); }
        };
        var inspector = service(inspectorContext, authentication("anna", false), repository, calls);
        assertThrows(AccessDeniedException.class, () -> inspector.reopen("Klinik", ID.toString()));
        var administrator = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forManager(String name) { calls.add("admin-permission"); throw new AccessDeniedException(); }
        };
        assertThrows(AccessDeniedException.class, () -> service(administrator, authentication("security_admin", true), repository, calls)
                .reopen("Klinik", ID.toString()));
        assertEquals(List.of("permission", "permission", "admin-permission"), calls);

        ClientContextResolver allowedManager = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forManager(String name) {
                calls.add("manager-permission"); return new ClientRef(1, name, ClientRole.MANAGER);
            }
        };
        var allowed = service(allowedManager, authentication("manager", false), repository, calls);
        assertEquals("CHECK_NOT_FOUND", assertThrows(NotFoundException.class, () -> allowed.reopen("Klinik", "bad")).code());
    }

    @Test
    void deleteChecksPermissionAndOwnershipBeforeLookup() {
        List<String> calls = new ArrayList<>();
        ClientContextResolver denied = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forInspector(String name) { calls.add("permission"); throw new NotFoundException("CLIENT_NOT_FOUND"); }
        };
        CheckRepositoryPort repository = new CheckRepositoryPort() {
            @Override public void delete(CheckScope scope, UUID id, boolean mayDeleteCompleted) { calls.add("delete"); }
        };
        assertEquals("CLIENT_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service(denied, authentication("anna", false), repository, calls).delete("Klinik", "bad")).code());
        assertEquals(List.of("permission"), calls);

        ClientContextResolver admin = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forInspector(String name) { calls.add("admin"); throw new AccessDeniedException(); }
        };
        assertEquals("FORBIDDEN", assertThrows(AccessDeniedException.class,
                () -> service(admin, authentication("security_admin", true), repository, calls).delete("Klinik", ID.toString())).code());
        assertEquals(List.of("permission", "admin"), calls);
    }

    @Test
    void inspectorDeletesOwnOpenCheckOnly() {
        var calls = new ArrayList<String>();
        CheckRepositoryPort repository = new CheckRepositoryPort() {
            @Override public void delete(CheckScope scope, UUID id, boolean mayDeleteCompleted) {
                assertEquals(new CheckScope(1, "anna"), scope);
                assertEquals(false, mayDeleteCompleted);
                calls.add("delete");
            }
        };
        service(member(ClientRole.INSPECTOR, calls), authentication("anna", false), repository, calls).delete("Klinik", ID.toString());
        assertEquals(List.of("permission", "delete"), calls);
    }

    @Test
    void inspectorCannotDeleteCompletedCheck() {
        var calls = new ArrayList<String>();
        CheckRepositoryPort repository = new CheckRepositoryPort() {
            @Override public void delete(CheckScope scope, UUID id, boolean mayDeleteCompleted) {
                if (!mayDeleteCompleted) throw new AccessDeniedException();
            }
        };
        assertEquals("FORBIDDEN", assertThrows(AccessDeniedException.class,
                () -> service(member(ClientRole.INSPECTOR, calls), authentication("anna", false), repository, calls)
                        .delete("Klinik", ID.toString())).code());
    }

    @Test
    void associateIsRejectedBeforeCheckRepositoryAccess() {
        var calls = new ArrayList<String>();
        CheckRepositoryPort repository = new CheckRepositoryPort() {
            @Override public void delete(CheckScope scope, UUID id, boolean mayDeleteCompleted) { calls.add("delete"); }
        };
        ClientContextResolver associate = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forInspector(String name) {
                calls.add("permission");
                throw new AccessDeniedException();
            }
        };
        assertEquals("FORBIDDEN", assertThrows(AccessDeniedException.class,
                () -> service(associate, authentication("cora", false), repository, calls)
                        .delete("Klinik", ID.toString())).code());
        assertEquals(List.of("permission"), calls);
    }

    @Test
    void managerDeletesAnyCheck() {
        var calls = new ArrayList<String>();
        CheckRepositoryPort repository = new CheckRepositoryPort() {
            @Override public void delete(CheckScope scope, UUID id, boolean mayDeleteCompleted) {
                assertEquals(new CheckScope(1, null), scope);
                assertEquals(true, mayDeleteCompleted);
                calls.add("delete");
            }
        };
        service(member(ClientRole.MANAGER, calls), authentication("manager", false), repository, calls).delete("Klinik", ID.toString());
        assertEquals(List.of("permission", "delete"), calls);
    }

    @Test
    void deleteOfMissingCheckIsNotFoundAndNonUuidIsNotFound() {
        var calls = new ArrayList<String>();
        CheckRepositoryPort repository = new CheckRepositoryPort() {
            @Override public void delete(CheckScope scope, UUID id, boolean mayDeleteCompleted) {
                throw new NotFoundException("CHECK_NOT_FOUND");
            }
        };
        var service = service(member(ClientRole.INSPECTOR, calls), authentication("anna", false), repository, calls);
        assertEquals("CHECK_NOT_FOUND", assertThrows(NotFoundException.class, () -> service.delete("Klinik", ID.toString())).code());
        assertEquals("CHECK_NOT_FOUND", assertThrows(NotFoundException.class, () -> service.delete("Klinik", "bad")).code());
    }

    private static CheckLifecycleService service(ClientContextResolver contexts, AuthenticationPort authentication,
            CheckRepositoryPort checks, List<String> calls) {
        return service(contexts, authentication, checks, calls, new RequiredRatingSource(List.of(), List.of(), List.of(), List.of()));
    }

    private static CheckLifecycleService service(ClientContextResolver contexts, AuthenticationPort authentication,
            CheckRepositoryPort checks, List<String> calls, RequiredRatingSource snapshot) {
        ReleaseRequiredRatingSourcePort source = new ReleaseRequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, UUID id, String owner) {
                calls.add("summary");
                return snapshot;
            }
        };
        CheckEntryRepositoryPort entries = new CheckEntryRepositoryPort() {
            @Override public CheckEntryKey resolve(CheckScope scope, UUID id, String unit, String item, String quality) {
                return new CheckEntryKey(1, 2, 3);
            }
            @Override public CheckEntry find(CheckScope scope, UUID id, long unit, long item) {
                return new CheckEntry(null, null, Map.of());
            }
        };
        return new CheckLifecycleService(contexts, authentication, checks,
                new CheckEntryService(contexts, authentication, checks, source, entries));
    }

    private static ClientContextResolver member(ClientRole role, List<String> calls) {
        return new ClientContextResolver(null, null, null) {
            @Override public ClientRef forInspector(String name) {
                calls.add("permission");
                return new ClientRef(1, name, role);
            }
        };
    }

    private static AuthenticationPort authentication(String username, boolean admin) {
        return new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser(username, admin, false, false); }
        };
    }
}
