package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckEntryRepositoryPort;
import de.oopexpert.checkit.CheckRepositoryPort;
import de.oopexpert.checkit.ReleaseRequiredRatingSourcePort;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.check.Check;
import de.oopexpert.checkit.domain.check.CheckCompletedException;
import de.oopexpert.checkit.domain.check.CheckEntry;
import de.oopexpert.checkit.domain.check.CheckEntryKey;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.check.CheckState;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import java.time.Instant;
import java.math.BigDecimal;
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
            @Override public ClientRef forInspector(String name) { calls.add("permission"); throw new NotFoundException("CLIENT_NOT_FOUND"); }
        };
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) { calls.add("check"); return Optional.empty(); }
        };
        CheckEntryService service = service(contexts, checks, calls);
        assertEquals("CLIENT_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.setQuantity("fremd", ID.toString(), "WC 1", "Mülleimer", 2)).code());
        assertEquals(List.of("permission"), calls);
        calls.clear();
        assertEquals("CLIENT_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.setUnitReason("fremd", ID.toString(), "WC 1", "Grund")).code());
        assertEquals(List.of("permission"), calls);
    }

    @Test
    void associateIsRejectedBeforeCheckRepositoryAccess() {
        var calls = new java.util.ArrayList<String>();
        ClientContextResolver associate = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forInspector(String name) {
                calls.add("permission"); throw new de.oopexpert.checkit.domain.identity.AccessDeniedException();
            }
        };
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) { calls.add("check"); return Optional.empty(); }
        };
        var failure = assertThrows(de.oopexpert.checkit.domain.identity.AccessDeniedException.class,
                () -> service(associate, checks, calls).get("Klinik", ID.toString()));
        assertEquals("FORBIDDEN", failure.code());
        assertEquals(List.of("permission"), calls);
    }

    @Test
    void ratingReasonChecksPermissionBeforeLoadingOrResolvingStructure() {
        var calls = new java.util.ArrayList<String>();
        ClientContextResolver contexts = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forInspector(String name) {
                calls.add("permission");
                throw new NotFoundException("CLIENT_NOT_FOUND");
            }
        };
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                calls.add("check");
                return Optional.empty();
            }
        };

        var failure = assertThrows(NotFoundException.class, () -> service(contexts, checks, calls)
                .setRatingReason("fremd", ID.toString(), "WC 1", "Mülleimer", "bestückt", "Grund"));

        assertEquals("CLIENT_NOT_FOUND", failure.code());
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
        var failure = assertThrows(de.oopexpert.checkit.domain.check.CheckCompletedException.class,
                () -> service(member(calls), checks, calls).setQuantity("Klinik", ID.toString(), "WC 1", "Mülleimer", 1));
        assertEquals("CHECK_COMPLETED", failure.getMessage());
        assertEquals(List.of("permission", "check"), calls);
    }

    @Test
    void ratingReasonRejectsCompletedCheckBeforeRepositoryWrite() {
        var calls = new java.util.ArrayList<String>();
        ClientContextResolver contexts = member(calls);
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                calls.add("check");
                return Optional.of(new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.COMPLETED));
            }
        };
        CheckEntryRepositoryPort entries = new CheckEntryRepositoryPort() {
            @Override public CheckEntryKey resolve(CheckScope scope, UUID id, String unit, String item, String quality) {
                calls.add("resolve");
                return new CheckEntryKey(1, 2, 3);
            }
            @Override public CheckEntry putRatingReason(CheckScope scope, UUID id, long unit, long item, long quality,
                    String reason) {
                calls.add("putRatingReason");
                return new CheckEntry(null, null, Map.of(), Map.of(quality, reason));
            }
            @Override public CheckEntry putReason(CheckScope scope, UUID id, long unit, long item, String reason) {
                calls.add("putReason");
                return new CheckEntry(null, reason, Map.of());
            }
            @Override public CheckEntry find(CheckScope scope, UUID id, long unit, long item) {
                calls.add("find");
                return new CheckEntry(null, null, Map.of(), Map.of(3L, "Grund"));
            }
        };
        ReleaseRequiredRatingSourcePort source = new ReleaseRequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, UUID id, String owner) {
                calls.add("source");
                return new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("WC 1", "Sanitär")),
                        List.of(new RequiredRatingSource.Assignment("Sanitär", "Mülleimer", "Stück")),
                        List.of(new RequiredRatingSource.QualityElement("Sanitär", "Mülleimer", "bestückt")),
                        List.of(new RequiredRatingSource.CheckElement("WC 1", "Mülleimer", BigDecimal.ONE)));
            }
        };
        var service = new CheckEntryService(contexts, authentication("anna"), checks, source, entries);

        var failure = assertThrows(CheckCompletedException.class, () -> service.setRatingReason(
                "Klinik", ID.toString(), "WC 1", "Mülleimer", "bestückt", "Grund"));

        assertEquals("CHECK_COMPLETED", failure.getMessage());
        assertEquals(List.of("permission", "check"), calls, "keine Struktur- oder Repository-Schreibzugriffe");

        calls.clear();
        var itemFailure = assertThrows(CheckCompletedException.class,
                () -> service.setReason("Klinik", ID.toString(), "WC 1", "Mülleimer", "Grund"));
        assertEquals("CHECK_COMPLETED", itemFailure.getMessage());
        assertEquals(List.of("permission", "check"), calls, "Prüfmerkmal-Schreiben endet vor Struktur und Repository");

    }

    @Test
    void setUnitReasonChecksPermissionBeforeLookingUpCheck() {
        var calls = new java.util.ArrayList<String>();
        ClientContextResolver contexts = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forInspector(String name) {
                calls.add("permission");
                throw new NotFoundException("CLIENT_NOT_FOUND");
            }
        };
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                calls.add("check");
                return Optional.empty();
            }
        };

        var failure = assertThrows(NotFoundException.class, () -> service(contexts, checks, calls)
                .setUnitReason("fremd", ID.toString(), "WC 1", "Grund"));

        assertEquals("CLIENT_NOT_FOUND", failure.code());
        assertEquals(List.of("permission"), calls);
    }

    @Test
    void getSortsUnitsItemsAndQualityNamesNaturallyAndLoadsStructureOnce() {
        var sourceCalls = new java.util.ArrayList<String>();
        var snapshot = new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit("WC 10", "Sanitär"), new RequiredRatingSource.Unit("WC 2", "Sanitär")),
                List.of(new RequiredRatingSource.Assignment("Sanitär", "wc 10", "Stück"),
                        new RequiredRatingSource.Assignment("Sanitär", "Ähre", "Stück"),
                        new RequiredRatingSource.Assignment("Sanitär", "bODen 2", "Stück"),
                        new RequiredRatingSource.Assignment("Sanitär", "Boden 10", "Stück")),
                List.of(new RequiredRatingSource.QualityElement("Sanitär", "wc 10", "Geruch 10"),
                        new RequiredRatingSource.QualityElement("Sanitär", "wc 10", "Ähre"),
                        new RequiredRatingSource.QualityElement("Sanitär", "wc 10", "Geruch 2"),
                        new RequiredRatingSource.QualityElement("Sanitär", "wc 10", "sauber"),
                        new RequiredRatingSource.QualityElement("Sanitär", "Ähre", "sauber"),
                        new RequiredRatingSource.QualityElement("Sanitär", "bODen 2", "sauber"),
                        new RequiredRatingSource.QualityElement("Sanitär", "Boden 10", "sauber")),
                List.of());
        ClientContextResolver contexts = member(new java.util.ArrayList<>());
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                return Optional.of(new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.OPEN));
            }
        };
        ReleaseRequiredRatingSourcePort source = new ReleaseRequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, UUID id, String owner) {
                sourceCalls.add(owner);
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

        var view = new CheckEntryService(contexts, authentication("anna"), checks, source, entries).get("Klinik", ID.toString());

        assertEquals(List.of("WC 2", "WC 10"), view.units().stream().map(CheckEntryService.UnitView::name).toList());
        assertEquals(List.of("bODen 2", "Boden 10", "wc 10", "Ähre"),
                view.units().get(0).items().stream().map(CheckEntryService.ItemView::checkElementType).toList());
        assertEquals(List.of("Geruch 2", "Geruch 10", "sauber", "Ähre"),
                view.units().get(0).items().get(2).ratings().stream().map(CheckEntryService.RatingView::qualityElementType).toList());
        assertEquals(14, view.summary().missing());
        assertEquals(view.summary().missing(), view.summary().missingRatings().size());
        assertEquals(new CheckEntryService.MissingRating("WC 2", "bODen 2", "sauber"),
                view.summary().missingRatings().getFirst());
        assertEquals(new CheckEntryService.MissingRating("WC 10", "Ähre", "sauber"),
                view.summary().missingRatings().getLast());
        assertEquals(List.of("anna"), sourceCalls);
    }

    @Test
    void summaryCountsReasonedRatingsAsDoneButNotRecordedOrMissing() {
        ClientContextResolver contexts = member(new java.util.ArrayList<>());
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                return Optional.of(new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.OPEN));
            }
        };
        ReleaseRequiredRatingSourcePort source = new ReleaseRequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, UUID id, String owner) {
                return new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("WC 1", "Sanitär")),
                        List.of(new RequiredRatingSource.Assignment("Sanitär", "Mülleimer", "Stück")),
                        List.of(new RequiredRatingSource.QualityElement("Sanitär", "Mülleimer", "bestückt")),
                        List.of(new RequiredRatingSource.CheckElement("WC 1", "Mülleimer", new BigDecimal("3"))));
            }
        };
        CheckEntryRepositoryPort entries = new CheckEntryRepositoryPort() {
            @Override public CheckEntryKey resolve(CheckScope scope, UUID id, String unit, String item, String quality) {
                return new CheckEntryKey(1, 2, 3);
            }
            @Override public CheckEntry find(CheckScope scope, UUID id, long unit, long item) {
                return new CheckEntry(null, null, Map.of(), Map.of(3L, "nicht erforderlich"));
            }
        };

        var view = new CheckEntryService(contexts, authentication("anna"), checks, source, entries).get("Klinik", ID.toString());

        var rating = view.units().getFirst().items().getFirst().ratings().getFirst();
        assertEquals("REASONED", rating.state());
        assertEquals("nicht erforderlich", rating.reason());
        assertEquals("RATING", rating.reasonLevel());
        assertEquals(1, view.summary().total());
        assertEquals(1, view.summary().rated());
        assertEquals(0, view.summary().recorded());
        assertEquals(0, view.summary().missing());
        assertEquals(0, view.summary().missingRatings().size());
        assertEquals(1, view.summary().notRatedRatings());
    }

    @Test
    void summaryCountsMixedRatingItemUnitAndMissingStatesConsistently() {
        ClientContextResolver contexts = member(new java.util.ArrayList<>());
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                return Optional.of(new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.OPEN));
            }
        };
        ReleaseRequiredRatingSourcePort source = new ReleaseRequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, UUID id, String owner) {
                return new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("WC 1", "Sanitär"),
                                new RequiredRatingSource.Unit("WC 2", "Nebenraum")),
                        List.of(new RequiredRatingSource.Assignment("Sanitär", "Boden", "Stück"),
                                new RequiredRatingSource.Assignment("Sanitär", "Wand", "Stück"),
                                new RequiredRatingSource.Assignment("Nebenraum", "Toilette", "Stück")),
                        List.of(new RequiredRatingSource.QualityElement("Sanitär", "Boden", "sauber"),
                                new RequiredRatingSource.QualityElement("Sanitär", "Boden", "gepflegt"),
                                new RequiredRatingSource.QualityElement("Sanitär", "Boden", "trocken"),
                                new RequiredRatingSource.QualityElement("Sanitär", "Wand", "sauber"),
                                new RequiredRatingSource.QualityElement("Sanitär", "Wand", "gepflegt"),
                                new RequiredRatingSource.QualityElement("Nebenraum", "Toilette", "Spülung")),
                        List.of(new RequiredRatingSource.CheckElement("WC 1", "Boden", BigDecimal.ONE),
                                new RequiredRatingSource.CheckElement("WC 1", "Wand", BigDecimal.ONE),
                                new RequiredRatingSource.CheckElement("WC 2", "Toilette", BigDecimal.ONE)));
            }
        };
        CheckEntryRepositoryPort entries = new CheckEntryRepositoryPort() {
            @Override public CheckEntryKey resolve(CheckScope scope, UUID id, String unit, String item, String quality) {
                long unitId = unit.equals("WC 1") ? 1 : 2;
                long itemId = switch (item) {
                    case "Boden" -> 10;
                    case "Wand" -> 20;
                    case "Toilette" -> 30;
                    default -> throw new IllegalArgumentException(item);
                };
                long qualityId = switch (quality) {
                    case "sauber" -> 100;
                    case "gepflegt" -> 200;
                    case "trocken" -> 300;
                    case "Spülung" -> 400;
                    default -> throw new IllegalArgumentException(quality);
                };
                return new CheckEntryKey(unitId, itemId, qualityId);
            }
            @Override public CheckEntry find(CheckScope scope, UUID id, long unit, long item) {
                if (unit == 2) return new CheckEntry(null, null, Map.of(), Map.of(), "Prüfobjekt-Grund");
                if (item == 20) return new CheckEntry(null, "Prüfmerkmal-Grund", Map.of());
                if (unit == 1 && item == 10) {
                    return new CheckEntry(new BigDecimal("2"), null, Map.of(100L, BigDecimal.ONE),
                            Map.of(200L, "Zeilen-Grund"));
                }
                return new CheckEntry(null, null, Map.of());
            }
        };

        var view = new CheckEntryService(contexts, authentication("anna"), checks, source, entries)
                .get("Klinik", ID.toString());

        assertEquals(6, view.summary().total());
        assertEquals(5, view.summary().rated());
        assertEquals(1, view.summary().recorded());
        assertEquals(1, view.summary().missing());
        assertEquals(1, view.summary().missingRatings().size());
        assertEquals(new CheckEntryService.MissingRating("WC 1", "Boden", "trocken"),
                view.summary().missingRatings().getFirst());
        assertEquals(1, view.summary().notRatedRatings());
        assertEquals(1, view.summary().reasonedItems());
        assertEquals(1, view.summary().excludedUnits());
        assertEquals(List.of("WC 2"), view.summary().excludedUnitNames());
        assertEquals(6, view.summary().rated() + view.summary().missing());
        assertEquals("RATING", view.units().getFirst().items().getFirst().ratings().get(0).reasonLevel());
        assertEquals("RATED", view.units().getFirst().items().getFirst().ratings().get(1).state());
        assertEquals("ITEM", view.units().getFirst().items().get(1).ratings().getFirst().reasonLevel());
        assertEquals("UNIT", view.units().get(1).items().getFirst().ratings().getFirst().reasonLevel());
    }

    @Test
    void summaryCountsExcludedUnitsAsDoneAndKeepsTheirRatingsOutOfMissingAndRecorded() {
        ClientContextResolver contexts = member(new java.util.ArrayList<>());
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                return Optional.of(new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.OPEN));
            }
        };
        ReleaseRequiredRatingSourcePort source = new ReleaseRequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, UUID id, String owner) {
                return new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("WC 2", "Sanitär"),
                                new RequiredRatingSource.Unit("WC 10", "Sanitär")),
                        List.of(new RequiredRatingSource.Assignment("Sanitär", "Sauberkeit", "Stück")),
                        List.of(new RequiredRatingSource.QualityElement("Sanitär", "Sauberkeit", "Geruch")),
                        List.of(new RequiredRatingSource.CheckElement("WC 2", "Sauberkeit", BigDecimal.ONE),
                                new RequiredRatingSource.CheckElement("WC 10", "Sauberkeit", BigDecimal.ONE)));
            }
        };
        CheckEntryRepositoryPort entries = new CheckEntryRepositoryPort() {
            @Override public CheckEntryKey resolve(CheckScope scope, UUID id, String unit, String item, String quality) {
                return new CheckEntryKey(unit.equals("WC 2") ? 2 : 10, 1, 1);
            }
            @Override public CheckEntry find(CheckScope scope, UUID id, long unit, long item) {
                return unit == 2 ? new CheckEntry(null, null, Map.of(), Map.of(), "nicht bewertbar")
                        : new CheckEntry(null, null, Map.of());
            }
        };

        var view = new CheckEntryService(contexts, authentication("anna"), checks, source, entries).get("Klinik", ID.toString());

        assertEquals(2, view.summary().total());
        assertEquals(1, view.summary().rated());
        assertEquals(0, view.summary().recorded());
        assertEquals(1, view.summary().missing());
        assertEquals(1, view.summary().missingRatings().size());
        assertEquals(1, view.summary().excludedUnits());
        assertEquals(List.of("WC 2"), view.summary().excludedUnitNames());
        var excluded = view.units().getFirst();
        assertEquals("WC 2", excluded.name());
        assertEquals("nicht bewertbar", excluded.reason());
        var rating = excluded.items().getFirst().ratings().getFirst();
        assertEquals("REASONED", rating.state());
        assertEquals("UNIT", rating.reasonLevel());
        assertEquals("nicht bewertbar", rating.reason());
        assertEquals(null, view.units().get(1).reason());
    }

    @Test
    void setUnitReasonWritesNormalizedValueAndReturnsUnitView() {
        var calls = new java.util.ArrayList<String>();
        ClientContextResolver contexts = member(calls);
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                calls.add("check");
                return Optional.of(new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.OPEN));
            }
        };
        ReleaseRequiredRatingSourcePort source = new ReleaseRequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, UUID id, String owner) {
                calls.add("structure");
                return new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("WC 1", "Sanitär")),
                        List.of(new RequiredRatingSource.Assignment("Sanitär", "Mülleimer", "Stück")),
                        List.of(new RequiredRatingSource.QualityElement("Sanitär", "Mülleimer", "bestückt")),
                        List.of(new RequiredRatingSource.CheckElement("WC 1", "Mülleimer", BigDecimal.ONE)));
            }
        };
        CheckEntryRepositoryPort entries = new CheckEntryRepositoryPort() {
            @Override public long resolveUnit(CheckScope scope, UUID id, String unit) {
                calls.add("resolveUnit");
                return 1;
            }
            @Override public CheckEntry putUnitReason(CheckScope scope, UUID id, long unit, String reason) {
                calls.add("putUnitReason:" + reason);
                return new CheckEntry(null, null, Map.of(), Map.of(), reason);
            }
            @Override public CheckEntryKey resolve(CheckScope scope, UUID id, String unit, String item, String quality) {
                return new CheckEntryKey(1, 2, 3);
            }
            @Override public CheckEntry find(CheckScope scope, UUID id, long unit, long item) {
                return new CheckEntry(null, null, Map.of(), Map.of(), "nicht bewertbar");
            }
        };

        var result = new CheckEntryService(contexts, authentication("anna"), checks, source, entries)
                .setUnitReason("Klinik", ID.toString(), "WC 1", "  nicht bewertbar  ");

        assertEquals("WC 1", result.name());
        assertEquals("Sanitär", result.category());
        assertEquals("nicht bewertbar", result.reason());
        assertEquals(List.of("permission", "check", "structure", "resolveUnit", "putUnitReason:nicht bewertbar"), calls);
    }

    @Test
    void setUnitReasonRejectsCompletedCheckBeforeStructureOrRepositoryWrite() {
        var calls = new java.util.ArrayList<String>();
        ClientContextResolver contexts = member(calls);
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                calls.add("check");
                return Optional.of(new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.COMPLETED));
            }
        };
        ReleaseRequiredRatingSourcePort source = new ReleaseRequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, UUID id, String owner) {
                calls.add("structure");
                return empty();
            }
        };
        CheckEntryRepositoryPort entries = new CheckEntryRepositoryPort() {
            @Override public long resolveUnit(CheckScope scope, UUID id, String unit) {
                calls.add("resolveUnit");
                return 1;
            }
            @Override public CheckEntry putUnitReason(CheckScope scope, UUID id, long unit, String reason) {
                calls.add("putUnitReason");
                return new CheckEntry(null, null, Map.of(), Map.of(), reason);
            }
        };

        var failure = assertThrows(CheckCompletedException.class, () -> new CheckEntryService(
                contexts, authentication("anna"), checks, source, entries)
                .setUnitReason("Klinik", ID.toString(), "WC 1", "Grund"));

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

    private static AuthenticationPort authentication(String username) {
        return new AuthenticationPort() {
            @Override public AuthenticatedUser currentUser() { return new AuthenticatedUser(username, false, false, false); }
        };
    }

    private static ClientContextResolver member(List<String> calls) {
        return new ClientContextResolver(null, null, null) {
            @Override public ClientRef forInspector(String name) { calls.add("permission"); return new ClientRef(1, name, ClientRole.INSPECTOR); }
        };
    }

    private static RequiredRatingSource empty() {
        return new RequiredRatingSource(List.of(), List.of(), List.of(), List.of());
    }
}
