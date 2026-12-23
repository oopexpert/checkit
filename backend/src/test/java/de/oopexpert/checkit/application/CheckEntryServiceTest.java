package de.oopexpert.checkit.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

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
            @Override public CheckEntry putRatingNote(CheckScope scope, UUID id, long unit, long item, long quality,
                    boolean notRated, String reason) {
                calls.add("putRatingNote");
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
                        List.of(new RequiredRatingSource.Assignment("Sanitär", "Mülleimer", "Stück", 5)),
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
                List.of(new RequiredRatingSource.Assignment("Sanitär", "wc 10", "Stück", 5),
                        new RequiredRatingSource.Assignment("Sanitär", "Ähre", "Stück", 5),
                        new RequiredRatingSource.Assignment("Sanitär", "bODen 2", "Stück", 5),
                        new RequiredRatingSource.Assignment("Sanitär", "Boden 10", "Stück", 5)),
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
    void itemsOrderedByLevelThenNaturalName() {
        var view = viewOf(new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit("WC 2", "Sanitaer")),
                List.of(new RequiredRatingSource.Assignment("Sanitaer", "Decke", "Stueck", 9),
                        new RequiredRatingSource.Assignment("Sanitaer", "Waschbecken", "Stueck", 3),
                        new RequiredRatingSource.Assignment("Sanitaer", "Fussboden", "Stueck", 1),
                        new RequiredRatingSource.Assignment("Sanitaer", "Spiegel", "Stueck", 3),
                        new RequiredRatingSource.Assignment("Sanitaer", "Fenster 10", "Stueck", 3),
                        new RequiredRatingSource.Assignment("Sanitaer", "Fenster 2", "Stueck", 3)),
                List.of(quality("Decke"), quality("Waschbecken"), quality("Fussboden"), quality("Spiegel"),
                        quality("Fenster 10"), quality("Fenster 2")),
                List.of()));

        assertEquals(List.of("Fussboden", "Fenster 2", "Fenster 10", "Spiegel", "Waschbecken", "Decke"),
                view.units().getFirst().items().stream().map(CheckEntryService.ItemView::checkElementType).toList());
        assertEquals(List.of("Fussboden", "Fenster 2", "Fenster 10", "Spiegel", "Waschbecken", "Decke"),
                view.summary().missingRatings().stream().map(CheckEntryService.MissingRating::checkElementType).toList(),
                "Zusammenfassung folgt der Serverreihenfolge");
    }

    @Test
    void unitOrderUnchangedWhileLevelOnlyOrdersItemsInsideAUnit() {
        var view = viewOf(new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit("WC 10", "Sanitaer"), new RequiredRatingSource.Unit("WC 2", "Sanitaer"),
                        new RequiredRatingSource.Unit("Flur", "Flur")),
                List.of(new RequiredRatingSource.Assignment("Sanitaer", "Boden", "Stueck", 9),
                        new RequiredRatingSource.Assignment("Flur", "Wand", "Stueck", 1)),
                List.of(quality("Boden"), new RequiredRatingSource.QualityElement("Flur", "Wand", "sauber")),
                List.of()));

        assertEquals(List.of("Flur", "WC 2", "WC 10"), view.units().stream().map(CheckEntryService.UnitView::name).toList());
    }

    @Test
    void sameLevelFallsBackToNaturalNameAsBefore() {
        var view = viewOf(new RequiredRatingSource(
                List.of(new RequiredRatingSource.Unit("WC", "Sanitaer")),
                List.of(new RequiredRatingSource.Assignment("Sanitaer", "wc 10", "Stueck", 5),
                        new RequiredRatingSource.Assignment("Sanitaer", "Boden 2", "Stueck", 5),
                        new RequiredRatingSource.Assignment("Sanitaer", "Boden 10", "Stueck", 5)),
                List.of(quality("wc 10"), quality("Boden 2"), quality("Boden 10")), List.of()));

        assertEquals(List.of("Boden 2", "Boden 10", "wc 10"),
                view.units().getFirst().items().stream().map(CheckEntryService.ItemView::checkElementType).toList());
    }

    private static RequiredRatingSource.QualityElement quality(String item) {
        return new RequiredRatingSource.QualityElement("Sanitaer", item, "sauber");
    }

    private static CheckEntryService.View viewOf(RequiredRatingSource snapshot) {
        CheckRepositoryPort checks = new CheckRepositoryPort() {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                return Optional.of(new Check(ID, "Profil", 1, Instant.EPOCH, "anna", CheckState.OPEN));
            }
        };
        ReleaseRequiredRatingSourcePort source = new ReleaseRequiredRatingSourcePort() {
            @Override public RequiredRatingSource load(long clientId, UUID id, String owner) { return snapshot; }
        };
        CheckEntryRepositoryPort entries = new CheckEntryRepositoryPort() {
            @Override public CheckEntryKey resolve(CheckScope scope, UUID id, String unit, String item, String quality) {
                return new CheckEntryKey(1, 2, 3);
            }
            @Override public CheckEntry find(CheckScope scope, UUID id, long unit, long item) {
                return new CheckEntry(null, null, Map.of());
            }
        };
        return new CheckEntryService(member(new java.util.ArrayList<>()), authentication("anna"), checks, source, entries)
                .get("Klinik", ID.toString());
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
                        List.of(new RequiredRatingSource.Assignment("Sanitär", "Mülleimer", "Stück", 5)),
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
                        List.of(new RequiredRatingSource.Assignment("Sanitär", "Boden", "Stück", 5),
                                new RequiredRatingSource.Assignment("Sanitär", "Wand", "Stück", 5),
                                new RequiredRatingSource.Assignment("Nebenraum", "Toilette", "Stück", 5)),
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
                        List.of(new RequiredRatingSource.Assignment("Sanitär", "Sauberkeit", "Stück", 5)),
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
                        List.of(new RequiredRatingSource.Assignment("Sanitär", "Mülleimer", "Stück", 5)),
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

    @Test
    void ratingNoteChecksPermissionBeforeLoadingOrResolvingStructure() {
        var fixture = new NoteFixture();
        ClientContextResolver denied = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forInspector(String name) {
                fixture.calls.add("permission");
                throw new NotFoundException("CLIENT_NOT_FOUND");
            }
        };
        var service = fixture.service(denied);

        assertEquals("CLIENT_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.setRatingNote("fremd", ID.toString(), "WC 1", "Bin", "q1", false, "Kommentar")).code());
        assertEquals(List.of("permission"), fixture.calls);
        fixture.calls.clear();
        assertEquals("CLIENT_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.setRatingNote("fremd", ID.toString(), "WC 1", "Bin", "q1", true, "  ")).code(),
                "auch ein ungueltiger Text verraet nichts vor dem Recht");
        assertEquals(List.of("permission"), fixture.calls);
    }

    @Test
    void rejectionOrderOnCommentWrite() {
        var fixture = new NoteFixture();
        var service = fixture.service(member(fixture.calls));

        fixture.known = false;
        assertEquals("CHECK_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> service.setRatingNote("Klinik", ID.toString(), "WC 1", "Bin", "q1", true, " ")).code(),
                "fehlende Pruefung vor der Syntax");
        assertEquals(List.of("permission", "check"), fixture.calls);

        fixture.known = true;
        fixture.calls.clear();
        var required = assertThrows(de.oopexpert.checkit.domain.shared.ValidationException.class,
                () -> service.setRatingNote("Klinik", ID.toString(), "WC 1", "Nope", "q1", true, " "));
        assertEquals("comment", required.fieldErrors().getFirst().field());
        assertEquals("REASON_REQUIRED", required.fieldErrors().getFirst().code());
        assertEquals(List.of("permission", "check"), fixture.calls, "Syntax-422 vor Struktur, Pfad und Repository");
        var tooLong = assertThrows(de.oopexpert.checkit.domain.shared.ValidationException.class,
                () -> service.setRatingNote("Klinik", ID.toString(), "WC 1", "Nope", "q1", false, "x".repeat(501)));
        assertEquals("comment", tooLong.fieldErrors().getFirst().field());
        assertEquals("REASON_TOO_LONG", tooLong.fieldErrors().getFirst().code());
        assertEquals(List.of("permission", "check", "permission", "check"), fixture.calls);

        fixture.calls.clear();
        assertEquals("CHECK_ITEM_NOT_FOUND", assertThrows(de.oopexpert.checkit.domain.check.CheckItemNotFoundException.class,
                () -> service.setRatingNote("Klinik", ID.toString(), "WC 1", "Nope", "q1", false, "ok")).code());
        assertEquals(List.of("permission", "check", "structure"), fixture.calls, "Pfad nach der Syntax, vor dem Repository");

        fixture.calls.clear();
        fixture.putFailure = new de.oopexpert.checkit.domain.check.ItemNotRatedException();
        assertThrows(de.oopexpert.checkit.domain.check.ItemNotRatedException.class,
                () -> service.setRatingNote("Klinik", ID.toString(), "WC 1", "Bin", "q1", false, "ok"));
        assertEquals(List.of("permission", "check", "structure", "put:q1:false:ok"), fixture.calls,
                "Zustandskonflikte entstehen erst unter der Sperre im Repository");
        fixture.putFailure = new de.oopexpert.checkit.domain.check.UnitExcludedException();
        assertThrows(de.oopexpert.checkit.domain.check.UnitExcludedException.class,
                () -> service.setRatingNote("Klinik", ID.toString(), "WC 1", "Bin", "q1", true, "Grund"));
    }

    @Test
    void refusesCommentOnCompletedCheck() {
        var fixture = new NoteFixture();
        fixture.state = CheckState.COMPLETED;
        var service = fixture.service(member(fixture.calls));

        var failure = assertThrows(CheckCompletedException.class,
                () -> service.setRatingNote("Klinik", ID.toString(), "WC 1", "Bin", "q1", false, "Kommentar"));

        assertEquals("CHECK_COMPLETED", failure.getMessage());
        assertEquals(List.of("permission", "check"), fixture.calls, "keine Struktur, kein Repository-Schreibzugriff");
    }

    @Test
    void ratingNoteWritesNormalizedTextAndAliasMapsReasonToNotRated() {
        var fixture = new NoteFixture();
        var service = fixture.service(member(fixture.calls));

        service.setRatingNote("Klinik", ID.toString(), "WC 1", "Bin", "q1", false, "  Spiegel gesprungen  ");
        service.setRatingNote("Klinik", ID.toString(), "WC 1", "Bin", "q1", false, "   ");
        service.setRatingReason("Klinik", ID.toString(), "WC 1", "Bin", "q1", "  Grund  ");
        service.setRatingReason("Klinik", ID.toString(), "WC 1", "Bin", "q1", null);

        assertEquals(List.of("put:q1:false:Spiegel gesprungen", "put:q1:false:null", "put:q1:true:Grund", "put:q1:false:null"),
                fixture.calls.stream().filter(call -> call.startsWith("put:")).toList());
        assertEquals("REASON_REQUIRED", assertThrows(de.oopexpert.checkit.domain.shared.ValidationException.class,
                () -> service.setRatingReason("Klinik", ID.toString(), "WC 1", "Bin", "q1", "  "))
                .fieldErrors().getFirst().code());
        assertEquals("reason", assertThrows(de.oopexpert.checkit.domain.shared.ValidationException.class,
                () -> service.setRatingReason("Klinik", ID.toString(), "WC 1", "Bin", "q1", "  "))
                .fieldErrors().getFirst().field(), "der Alias behaelt das Feld reason");
    }

    @Test
    void summaryCountsIgnoreCommentsForState() {
        var fixture = new NoteFixture();
        fixture.stored = new CheckEntry(new BigDecimal("3"), null, Map.of(100L, BigDecimal.ONE), Map.of(300L, "Begruendung"),
                Map.of(100L, "Kommentar zum Wert", 200L, "nur Kommentar"), null);

        var view = fixture.service(member(fixture.calls)).get("Klinik", ID.toString());

        var ratings = view.units().getFirst().items().getFirst().ratings();
        assertEquals(List.of("RATED", "MISSING", "REASONED", "MISSING"), ratings.stream().map(CheckEntryService.RatingView::state).toList());
        assertEquals(java.util.Arrays.asList("Kommentar zum Wert", "nur Kommentar", "Begruendung", null),
                ratings.stream().map(CheckEntryService.RatingView::comment).toList());
        assertEquals(java.util.Arrays.asList(null, null, "RATING", null),
                ratings.stream().map(CheckEntryService.RatingView::reasonLevel).toList(), "ein Kommentar ist keine Begruendung");
        assertEquals(4, view.summary().total());
        assertEquals(2, view.summary().rated());
        assertEquals(2, view.summary().missing());
        assertEquals(view.summary().total(), view.summary().rated() + view.summary().missing());
        assertEquals(1, view.summary().recorded());
        assertEquals(1, view.summary().notRatedRatings());
        assertEquals(List.of("q2", "q4"), view.summary().missingRatings().stream()
                .map(CheckEntryService.MissingRating::qualityElementType).toList(), "Kommentar ohne Wert steht in missingRatings");
    }

    @Test
    void itemAndUnitReasonRemoveRowCommentsAndRefuseWrites() {
        var fixture = new NoteFixture();
        fixture.stored = new CheckEntry(null, "Merkmal-Grund", Map.of(), Map.of(), Map.of(100L, "Altlast"), null);
        var itemLevel = fixture.service(member(fixture.calls)).get("Klinik", ID.toString());
        for (var rating : itemLevel.units().getFirst().items().getFirst().ratings()) {
            assertEquals("ITEM", rating.reasonLevel());
            assertEquals(null, rating.comment(), "unter hoeherer Ebene gibt es keinen eigenen Zeilentext");
        }
        fixture.stored = new CheckEntry(null, null, Map.of(), Map.of(), Map.of(100L, "Altlast"), "Objekt-Grund");
        var unitLevel = fixture.service(member(fixture.calls)).get("Klinik", ID.toString());
        for (var rating : unitLevel.units().getFirst().items().getFirst().ratings()) {
            assertEquals("UNIT", rating.reasonLevel());
            assertEquals(null, rating.comment());
        }

        fixture.putFailure = new de.oopexpert.checkit.domain.check.ItemNotRatedException();
        assertThrows(de.oopexpert.checkit.domain.check.ItemNotRatedException.class,
                () -> fixture.service(member(fixture.calls)).setRatingNote("Klinik", ID.toString(), "WC 1", "Bin", "q1", false, "x"));
    }

    @Test
    void quantityFollowUpChecksPermissionAndOwnershipBeforeLookup() {
        var fixture = new FollowUpFixture();
        ClientContextResolver denied = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forInspector(String name) {
                fixture.calls.add("permission");
                throw new de.oopexpert.checkit.domain.identity.AccessDeniedException();
            }
        };
        assertThrows(de.oopexpert.checkit.domain.identity.AccessDeniedException.class,
                () -> fixture.service(denied).setQuantity("Klinik", ID.toString(), "WC 1", "Bin", 4));
        assertEquals(List.of("permission"), fixture.calls);
        fixture.assertNothingTouched();

        fixture.calls.clear();
        fixture.known = false;
        assertEquals("CHECK_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> fixture.service(member(fixture.calls)).setQuantity("Klinik", ID.toString(), "WC 1", "Bin", 4)).code());
        assertEquals(List.of("permission", "check"), fixture.calls, "fremde Pruefung: kein Zugriff auf Struktur oder Repository");
        fixture.assertNothingTouched();
    }

    @Test
    void revokedMembershipBlocksFollowUp() {
        var fixture = new FollowUpFixture();
        fixture.source.setDraftDefault(1, "WC 1", "Bin", new BigDecimal("3"));
        ClientContextResolver revoked = new ClientContextResolver(null, null, null) {
            @Override public ClientRef forInspector(String name) { throw new NotFoundException("CLIENT_NOT_FOUND"); }
        };

        assertEquals("CLIENT_NOT_FOUND", assertThrows(NotFoundException.class,
                () -> fixture.service(revoked).setQuantity("Klinik", ID.toString(), "WC 1", "Bin", 9)).code());

        assertEquals(new BigDecimal("3"), fixture.draftQuantity().orElseThrow(), "Entwurf unveraendert");
        assertTrue(fixture.entries.calls().isEmpty());
    }

    @Test
    void firstQuantityBecomesDefault() {
        var fixture = new FollowUpFixture();
        fixture.source.setDraftDefault(1, "WC 1", "Bin", null);

        var item = fixture.service(member(fixture.calls)).setQuantity("Klinik", ID.toString(), "WC 1", "Bin", 4);

        assertEquals(new BigDecimal("4"), fixture.draftQuantity().orElseThrow());
        assertEquals(new BigDecimal("4"), item.defaultQuantity(), "die naechste Anzeige nutzt die nachgefuehrte Standardmenge");
        assertTrue(fixture.entries.calls().contains("followUp:WC 1:Bin:4:anna"), fixture.entries.calls().toString());
        assertEquals("manager", fixture.source.draftRow(1, "WC 1", "Bin").orElseThrow().createdBy(),
                "vorhandene Zeile: Ersteller und Markierung bleiben");
        assertFalse(fixture.source.draftRow(1, "WC 1", "Bin").orElseThrow().autoCreated());
    }

    @Test
    void differentQuantityOverwritesDefault() {
        var fixture = new FollowUpFixture();
        fixture.source.setDraftDefault(1, "WC 1", "Bin", new BigDecimal("3"));
        var service = fixture.service(member(fixture.calls));

        service.setQuantity("Klinik", ID.toString(), "WC 1", "Bin", 5);
        assertEquals(new BigDecimal("5"), fixture.draftQuantity().orElseThrow());

        service.setQuantity("Klinik", ID.toString(), "WC 1", "Bin", new BigDecimal("2.5"));
        assertEquals(new BigDecimal("2.5"), fixture.draftQuantity().orElseThrow(), "auch ein kleinerer Wert ueberschreibt");
    }

    @Test
    void clearedQuantityKeepsDefault() {
        var fixture = new FollowUpFixture();
        var service = fixture.service(member(fixture.calls));
        service.setQuantity("Klinik", ID.toString(), "WC 1", "Bin", 4);

        var cleared = service.setQuantity("Klinik", ID.toString(), "WC 1", "Bin", null);

        assertEquals(null, cleared.quantity());
        assertEquals(new BigDecimal("4"), fixture.draftQuantity().orElseThrow(), "geleerte Menge aendert die Standardmenge nicht");
        assertEquals(1, fixture.entries.calls().stream().filter(call -> call.startsWith("followUp:")).count());
    }

    @Test
    void noFollowUpWhenQuantityRejected() {
        record Case(String name, java.util.function.Consumer<FollowUpFixture> prepare, Number quantity, Class<? extends Throwable> error) { }
        List<Case> cases = List.of(
                new Case("zero", fixture -> { }, 0, de.oopexpert.checkit.domain.shared.ValidationException.class),
                new Case("above maximum", fixture -> { }, 1_000_001, de.oopexpert.checkit.domain.shared.ValidationException.class),
                new Case("not a number", fixture -> { }, Double.NaN, de.oopexpert.checkit.domain.shared.ValidationException.class),
                new Case("below rated values", fixture -> {
                    var service = fixture.service(member(fixture.calls));
                    service.setQuantity("Klinik", ID.toString(), "WC 1", "Bin", 6);
                    service.setRating("Klinik", ID.toString(), "WC 1", "Bin", "q1", 5);
                    fixture.source.removeDraftRow(1, "WC 1", "Bin"); // forget the follow-up of the preparation
                }, 3, de.oopexpert.checkit.domain.shared.ValidationException.class),
                new Case("item reasoned", fixture -> fixture.service(member(fixture.calls))
                        .setReason("Klinik", ID.toString(), "WC 1", "Bin", "Grund"), 2,
                        de.oopexpert.checkit.domain.check.ItemNotRatedException.class),
                new Case("unit excluded", fixture -> fixture.service(member(fixture.calls))
                        .setUnitReason("Klinik", ID.toString(), "WC 1", "Grund"), 2,
                        de.oopexpert.checkit.domain.check.UnitExcludedException.class),
                new Case("completed", fixture -> fixture.state = CheckState.COMPLETED, 2, CheckCompletedException.class),
                new Case("foreign check", fixture -> fixture.known = false, 2, NotFoundException.class));

        for (Case scenario : cases) {
            var fixture = new FollowUpFixture();
            scenario.prepare().accept(fixture);
            long followUpsBefore = fixture.entries.calls().stream().filter(call -> call.startsWith("followUp:")).count();

            assertThrows(scenario.error(), () -> fixture.service(member(fixture.calls))
                    .setQuantity("Klinik", ID.toString(), "WC 1", "Bin", scenario.quantity()), scenario.name());

            assertEquals(followUpsBefore, fixture.entries.calls().stream().filter(call -> call.startsWith("followUp:")).count(),
                    scenario.name() + ": keine Nachfuehrung");
            assertTrue(fixture.draftQuantity().isEmpty(), scenario.name() + ": kein Pruefmerkmal angelegt");
            assertEquals(new BigDecimal("3"), fixture.snapshotDefault(), scenario.name() + ": Vorbelegung unveraendert");
        }
    }

    @Test
    void prefillReadsDraftDefaultForFrozenRelease() {
        var fixture = new FollowUpFixture();
        assertEquals(new BigDecimal("3"), fixture.snapshotDefault(), "Schnappschuss der Freigabe");

        fixture.source.setDraftDefault(1, "WC 1", "Bin", new BigDecimal("7"));

        assertEquals(new BigDecimal("7"), fixture.snapshotDefault(), "die Vorbelegung kommt aus dem aktuellen Entwurf");
    }

    @Test
    void clearedDraftDefaultIsNoFallbackToFrozenValue() {
        var fixture = new FollowUpFixture();
        fixture.source.setDraftDefault(1, "WC 1", "Bin", null);

        assertEquals(null, fixture.snapshotDefault(), "NULL im Entwurf ist keine Rueckkehr zum eingefrorenen Wert");
    }

    @Test
    void deletedDraftElementIsNoErrorAndFallsBackToFrozenValue() {
        var fixture = new FollowUpFixture();
        fixture.source.setDraftDefault(1, "WC 1", "Bin", new BigDecimal("7"));
        fixture.source.removeDraftRow(1, "WC 1", "Bin");
        assertEquals(new BigDecimal("3"), fixture.snapshotDefault(), "Zeile geloescht: eingefrorener Wert");

        var item = fixture.service(member(fixture.calls)).setQuantity("Klinik", ID.toString(), "WC 1", "Bin", 2);

        assertEquals(new BigDecimal("2"), item.quantity());
        assertEquals(new BigDecimal("2"), fixture.draftQuantity().orElseThrow(), "die naechste Eingabe legt das Pruefmerkmal wieder an");
    }

    @Test
    void itemWithoutCheckElementGetsRowCreatedWithActorAsCreator() {
        var fixture = new FollowUpFixture();
        fixture.source.setSnapshot(1, ID, new RequiredRatingSource(fixture.structure().units(), fixture.structure().assignments(),
                fixture.structure().qualityElements(), List.of()));
        assertEquals(null, fixture.snapshotDefault());

        fixture.service(member(fixture.calls)).setQuantity("Klinik", ID.toString(), "WC 1", "Bin", 4);

        var row = fixture.source.draftRow(1, "WC 1", "Bin").orElseThrow();
        assertEquals(new BigDecimal("4"), row.quantity());
        assertEquals("anna", row.createdBy());
        assertTrue(row.autoCreated());
        assertEquals(new BigDecimal("4"), fixture.snapshotDefault());
    }

    @Test
    void deletedUnitOrAssignmentCreatesNothingAndIsNoError() {
        var fixture = new FollowUpFixture();
        fixture.source.markDraftParentGone(1, "WC 1", "Bin");

        var item = fixture.service(member(fixture.calls)).setQuantity("Klinik", ID.toString(), "WC 1", "Bin", 4);

        assertEquals(new BigDecimal("4"), item.quantity(), "die Menge der Pruefung wird gespeichert");
        assertTrue(fixture.draftQuantity().isEmpty(), "nirgends entsteht ein Pruefmerkmal");
        assertTrue(fixture.entries.calls().stream().noneMatch(call -> call.startsWith("followUp:")));
        assertEquals(new BigDecimal("3"), item.defaultQuantity(), "Vorbelegung faellt auf den eingefrorenen Wert zurueck");
    }

    @Test
    void recreatedUnitWithSameNameIsNotWritten() {
        // At the fake a re-created unit/assignment (same name, other origin) is the same state as a deleted one:
        // the draft row addressed through the frozen origin is gone. The origin match itself is proven by the IT of B2.
        var fixture = new FollowUpFixture();
        fixture.source.setDraftDefault(1, "WC 1", "Bin", new BigDecimal("6"));
        fixture.source.markDraftParentGone(1, "WC 1", "Bin");

        fixture.service(member(fixture.calls)).setQuantity("Klinik", ID.toString(), "WC 1", "Bin", 9);

        assertEquals(new BigDecimal("6"), fixture.draftQuantity().orElseThrow(), "die gleichnamige neue Zeile wird nicht beschrieben");
    }

    @Test
    void inspectorWithoutSchemaRightFollowsUpDefault() {
        var fixture = new FollowUpFixture();

        fixture.service(member(fixture.calls)).setQuantity("Klinik", ID.toString(), "WC 1", "Bin", 4);

        assertEquals(1, fixture.calls.stream().filter("permission"::equals).count(),
                "einzige Rechtepruefung ist die Pruefer-Pruefung (forInspector), kein Schemarecht");
        assertEquals(new BigDecimal("4"), fixture.draftQuantity().orElseThrow());
        assertEquals("anna", fixture.source.draftRow(1, "WC 1", "Bin").orElseThrow().createdBy());
    }

    @Test
    void followUpFailureFailsWholeRequest() {
        var fixture = new FollowUpFixture();
        fixture.source.failNextFollowUp(new IllegalStateException("persistence down"));

        assertThrows(IllegalStateException.class,
                () -> fixture.service(member(fixture.calls)).setQuantity("Klinik", ID.toString(), "WC 1", "Bin", 4));

        CheckEntryKey key = fixture.entries.resolve(new CheckScope(1, "anna"), ID, "WC 1", "Bin", "q1");
        assertEquals(null, fixture.entries.find(new CheckScope(1, "anna"), ID, key.unitId(), key.assignmentId()).quantity(),
                "die Menge wurde nicht gespeichert (eine Transaktion)");
        assertTrue(fixture.draftQuantity().isEmpty());
    }

    /** Dienst mit den echten Fakes: Struktur (WC 1 / Bin / q1) mit eingefrorener Standardmenge 3, Entwurf einstellbar. */
    private static final class FollowUpFixture {
        final List<String> calls = new java.util.ArrayList<>();
        final de.oopexpert.checkit.FakeReleaseRequiredRatingSource source = new de.oopexpert.checkit.FakeReleaseRequiredRatingSource();
        CheckState state = CheckState.OPEN;
        boolean known = true;
        final de.oopexpert.checkit.FakeCheckRepository checks = new de.oopexpert.checkit.FakeCheckRepository(null, null, null) {
            @Override public Optional<Check> find(CheckScope scope, UUID id) {
                calls.add("check");
                return known ? Optional.of(new Check(ID, "Profil", 1, Instant.EPOCH, "anna", state)) : Optional.empty();
            }
        };
        final de.oopexpert.checkit.FakeCheckEntryRepository entries = new de.oopexpert.checkit.FakeCheckEntryRepository(checks, source);

        FollowUpFixture() { source.setSnapshot(1, ID, structure()); }

        RequiredRatingSource structure() {
            return new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("WC 1", "Cat")),
                    List.of(new RequiredRatingSource.Assignment("Cat", "Bin", "pcs", 5)),
                    List.of(new RequiredRatingSource.QualityElement("Cat", "Bin", "q1")),
                    List.of(new RequiredRatingSource.CheckElement("WC 1", "Bin", new BigDecimal("3"))));
        }

        CheckEntryService service(ClientContextResolver contexts) {
            return new CheckEntryService(contexts, authentication("anna"), checks, source, entries);
        }

        Optional<BigDecimal> draftQuantity() {
            return source.draftRow(1, "WC 1", "Bin").map(de.oopexpert.checkit.FakeReleaseRequiredRatingSource.DraftRow::quantity);
        }

        /** The default quantity the next display of the check would pre-fill. */
        BigDecimal snapshotDefault() {
            return de.oopexpert.checkit.domain.check.RequiredRatings.compute(source.load(1, ID, "anna"))
                    .ratings().getFirst().defaultQuantity();
        }

        void assertNothingTouched() {
            assertTrue(entries.calls().isEmpty(), entries.calls().toString());
            assertTrue(source.calls().isEmpty(), source.calls().toString());
            assertTrue(draftQuantity().isEmpty());
        }
    }
    /** Dienst mit Rekorder: eine Struktur (WC 1 / Bin / q1..q4), Zeilenzustand und Fehler des Repositories einstellbar. */
    private static final class NoteFixture {
        final List<String> calls = new java.util.ArrayList<>();
        CheckState state = CheckState.OPEN;
        boolean known = true;
        CheckEntry stored = new CheckEntry(null, null, Map.of());
        RuntimeException putFailure;

        CheckEntryService service(ClientContextResolver contexts) {
            CheckRepositoryPort checks = new CheckRepositoryPort() {
                @Override public Optional<Check> find(CheckScope scope, UUID id) {
                    calls.add("check");
                    return known ? Optional.of(new Check(ID, "Profil", 1, Instant.EPOCH, "anna", state)) : Optional.empty();
                }
            };
            ReleaseRequiredRatingSourcePort source = new ReleaseRequiredRatingSourcePort() {
                @Override public RequiredRatingSource load(long clientId, UUID id, String owner) {
                    calls.add("structure");
                    return new RequiredRatingSource(List.of(new RequiredRatingSource.Unit("WC 1", "Cat")),
                            List.of(new RequiredRatingSource.Assignment("Cat", "Bin", "pcs", 5)),
                            List.of(new RequiredRatingSource.QualityElement("Cat", "Bin", "q1"),
                                    new RequiredRatingSource.QualityElement("Cat", "Bin", "q2"),
                                    new RequiredRatingSource.QualityElement("Cat", "Bin", "q3"),
                                    new RequiredRatingSource.QualityElement("Cat", "Bin", "q4")),
                            List.of(new RequiredRatingSource.CheckElement("WC 1", "Bin", new BigDecimal("3"))));
                }
            };
            CheckEntryRepositoryPort entries = new CheckEntryRepositoryPort() {
                @Override public CheckEntryKey resolve(CheckScope scope, UUID id, String unit, String item, String quality) {
                    return new CheckEntryKey(1, 2, quality == null ? 0 : Long.parseLong(quality.substring(1)) * 100);
                }
                @Override public CheckEntry putRatingNote(CheckScope scope, UUID id, long unit, long item, long quality,
                        boolean notRated, String comment) {
                    calls.add("put:q" + quality / 100 + ":" + notRated + ":" + comment);
                    if (putFailure != null) throw putFailure;
                    return stored;
                }
                @Override public CheckEntry find(CheckScope scope, UUID id, long unit, long item) { return stored; }
            };
            return new CheckEntryService(contexts, authentication("anna"), checks, source, entries);
        }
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
            @Override public CheckEntry putQuantity(CheckScope scope, UUID id, long unit, long item, java.math.BigDecimal quantity, String actor) {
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
