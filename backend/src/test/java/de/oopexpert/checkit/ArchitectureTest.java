package de.oopexpert.checkit;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.fields;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.Architectures.layeredArchitecture;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaConstructorCall;
import com.tngtech.archunit.core.domain.JavaModifier;
import com.tngtech.archunit.core.domain.JavaMethod;
import com.tngtech.archunit.core.domain.JavaMethodCall;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;
import de.oopexpert.oopdi.Scope;
import de.oopexpert.oopdi.annotation.InjectInstance;
import de.oopexpert.oopdi.annotation.InjectSet;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.Arrays;
import java.util.Set;

/**
 * Erzwingt die Architekturregeln aus {@code docs/workflow/00-masterplan/architecture.md} (Abschnitte 3.2 und 3.3).
 * Gilt fuer den Produktionscode (Tests ausgenommen).
 */
@AnalyzeClasses(packages = "de.oopexpert.checkit", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {

    private static final String ROOT = "de.oopexpert.checkit";
    private static final String DOMAIN = ROOT + ".domain..";
    private static final String APPLICATION = ROOT + ".application..";
    private static final String HTTP = ROOT + ".adapters.inbound.http";
    private static final String INBOUND_HTTP = HTTP + "..";
    private static final String HTTP_ROUTING = HTTP + ".routing";
    private static final String HTTP_SECURITY = HTTP + ".security";
    private static final Set<String> HTTP_FEATURE_PACKAGES = Set.of(
            HTTP + ".identity", HTTP + ".client", HTTP + ".schema", HTTP + ".profile", HTTP + ".check", HTTP + ".system");
    private static final String OUTBOUND_PERSISTENCE = ROOT + ".adapters.outbound.persistence..";
    private static final String OUTBOUND_SECURITY = ROOT + ".adapters.outbound.security..";
    private static final String SHARED = ROOT + ".adapters.shared..";
    private static final String BOOTSTRAP = ROOT + ".bootstrap..";

    // ---------------------------------------------------------------- Schichten

    /** Abhaengigkeiten zeigen nur nach innen; das Wurzelpackage (exakt) ist die Port-Schicht. */
    @ArchTest
    static final ArchRule layers = layeredArchitecture()
            .consideringOnlyDependenciesInLayers()
            .withOptionalLayers(true)
            .layer("Domain").definedBy(DOMAIN)
            .layer("Ports").definedBy(ROOT)
            .layer("Application").definedBy(APPLICATION)
            .layer("Inbound").definedBy(INBOUND_HTTP)
            .layer("Persistence").definedBy(OUTBOUND_PERSISTENCE)
            .layer("SecurityAdapter").definedBy(OUTBOUND_SECURITY)
            .layer("Shared").definedBy(SHARED)
            .layer("Bootstrap").definedBy(BOOTSTRAP)
            .whereLayer("Bootstrap").mayNotBeAccessedByAnyLayer()
            .whereLayer("Inbound").mayOnlyBeAccessedByLayers("Bootstrap")
            .whereLayer("Persistence").mayOnlyBeAccessedByLayers("Bootstrap")
            .whereLayer("SecurityAdapter").mayOnlyBeAccessedByLayers("Bootstrap")
            .whereLayer("Shared").mayOnlyBeAccessedByLayers("Inbound", "Persistence", "SecurityAdapter", "Bootstrap")
            .whereLayer("Application").mayOnlyBeAccessedByLayers("Inbound", "Bootstrap")
            .whereLayer("Ports").mayOnlyBeAccessedByLayers("Application", "Inbound", "Persistence", "SecurityAdapter", "Bootstrap")
            .whereLayer("Domain").mayOnlyBeAccessedByLayers("Ports", "Application", "Inbound", "Persistence", "SecurityAdapter", "Bootstrap")
            .whereLayer("Domain").mayNotAccessAnyLayer()
            .whereLayer("Ports").mayOnlyAccessLayers("Domain")
            .whereLayer("Application").mayOnlyAccessLayers("Domain", "Ports")
            .whereLayer("Shared").mayNotAccessAnyLayer();

    /** Adapter haengen nie von anderen Adaptern ab (nur ueber Ports oder adapters.shared). */
    @ArchTest
    static final ArchRule adaptersDoNotDependOnEachOther = slices()
            .matching(ROOT + ".adapters.(*).(*)..")
            .should().notDependOnEachOther();

    /** Die Domaene ist reines Java. */
    @ArchTest
    static final ArchRule domainIsPlainJava = classes().that().resideInAPackage(DOMAIN)
            .should().onlyDependOnClassesThat().resideInAnyPackage("java..", DOMAIN);

    /** Die Anwendungsschicht kennt keine Frameworks und keine Infrastruktur. */
    @ArchTest
    static final ArchRule applicationIsFrameworkFree = noClasses().that().resideInAPackage(APPLICATION)
            .should().dependOnClassesThat().resideInAnyPackage(
                    "io.javalin..", "org.eclipse.jetty..", "java.sql..", "javax.sql..", "org.flywaydb..",
                    "com.zaxxer..", "org.postgresql..", "com.fasterxml..", "de.oopexpert.security..");

    @ArchTest
    static final ArchRule javalinOnlyInHttpAdapter = noClasses().that().resideOutsideOfPackage(INBOUND_HTTP)
            .should().dependOnClassesThat().resideInAnyPackage("io.javalin..", "org.eclipse.jetty..");

    @ArchTest
    static final ArchRule requestBodiesAreReadOnlyByJsonSupport = noClasses()
            .that().resideInAPackage(INBOUND_HTTP)
            .and().haveSimpleNameNotEndingWith("JsonSupport")
            .should().callMethodWhere(new DescribedPredicate<JavaMethodCall>("read request bodies outside JsonSupport") {
                @Override public boolean test(JavaMethodCall call) {
                    return call.getTargetOwner().getName().equals("io.javalin.http.Context")
                            && Set.of("body", "bodyAsBytes", "bodyStreamAsClass", "bodyInputStream", "bodyAsClass")
                                    .contains(call.getName());
                }
            });

    @ArchTest
    static final ArchRule jdbcHikariFlywayOnlyInPersistenceAdapter = noClasses()
            .that().resideOutsideOfPackages(OUTBOUND_PERSISTENCE, ROOT)
            .should().dependOnClassesThat().resideInAnyPackage(
                    "java.sql..", "javax.sql..", "org.postgresql..", "com.zaxxer..", "org.flywaydb..");

    @ArchTest
    static final ArchRule securityLibraryOnlyInSecurityAdapter = noClasses().that().resideOutsideOfPackage(OUTBOUND_SECURITY)
            .should().dependOnClassesThat().resideInAPackage("de.oopexpert.security..");

    @ArchTest
    static final ArchRule onlyOriginGuardChecksCsrf = classes().that().resideInAPackage(INBOUND_HTTP)
            .should(onlyOriginGuardCallsCsrfValidation());

    @ArchTest
    static final ArchRule sessionTokenValueIsReadOnlyAtSecurityBoundaries = classes()
            .should(readSessionTokenValueOnlyAtBoundaries());

    @ArchTest
    static final ArchRule sessionTokenContractsAreNotStrings = classes()
            .that().resideInAnyPackage(ROOT, APPLICATION, INBOUND_HTTP, OUTBOUND_SECURITY)
            .should(notExposeSessionTokenStrings());

    @ArchTest
    static final ArchRule sessionTokenIsNotAnHttpResponseType = classes().that().resideInAPackage(INBOUND_HTTP)
            .should(notExposeSessionTokenInHttpTypes());

    @ArchTest
    static final ArchRule httpSubpackagesAreFreeOfCycles = slices()
            .matching(HTTP + ".(*)..")
            .should().beFreeOfCycles();

    @ArchTest
    static final ArchRule httpFeaturesDoNotDependOnEachOther = classes()
            .that().resideInAPackage(INBOUND_HTTP)
            .should(notDependOnOtherHttpFeature());

    @ArchTest
    static final ArchRule routeProtectionDoesNotComparePaths = noClasses()
            .that().haveFullyQualifiedName(HTTP_SECURITY + ".SecurityContextWrapper")
            .or().haveFullyQualifiedName(HTTP_SECURITY + ".OriginGuard")
            .should().callMethodWhere(new DescribedPredicate<JavaMethodCall>("compare route paths") {
                @Override public boolean test(JavaMethodCall call) {
                    return call.getTargetOwner().isAssignableTo(String.class)
                            && Set.of("equals", "equalsIgnoreCase", "startsWith", "endsWith", "contains", "matches")
                                    .contains(call.getName())
                            || call.getTargetOwner().getName().equals("java.util.Objects") && call.getName().equals("equals");
                }
            });

    @ArchTest
    static final ArchRule onlyApiAccessRegistersHttpRoutes = noClasses().that().resideInAPackage(INBOUND_HTTP)
            .and().haveFullyQualifiedName(HTTP_ROUTING + ".ApiAccess")
            .should().callMethodWhere(new DescribedPredicate<JavaMethodCall>("register HTTP routes") {
                @Override public boolean test(JavaMethodCall call) {
                    return call.getTargetOwner().getName().equals("io.javalin.router.JavalinDefaultRoutingApi")
                            && Set.of("get", "post", "put", "patch", "delete").contains(call.getName());
                }
            });

    // ---------------------------------------------------------------- Ports (K2)

    /** Das Wurzelpackage enthaelt nur Ports: konkrete Vertragsklassen mit {@code @Injectable(profiles = "port")}. */
    @ArchTest
    static final ArchRule rootPackageContainsOnlyPorts = classes().that().resideInAPackage(ROOT)
            .should(bePortClasses());

    // ---------------------------------------------------------------- oopdi-Regeln (K1)

    @ArchTest
    static final ArchRule managedClassesAreNotFinal = classes().that().areAnnotatedWith(Injectable.class)
            .should().notHaveModifier(JavaModifier.FINAL);

    @ArchTest
    static final ArchRule managedClassesHaveExactlyOneConstructor = classes().that().areAnnotatedWith(Injectable.class)
            .should(haveExactlyOneConstructor());

    @ArchTest
    static final ArchRule managedClassesUseGlobalScopeOnly = classes().that().areAnnotatedWith(Injectable.class)
            .should(haveGlobalScope());

    @ArchTest
    static final ArchRule noFieldInjection = fields().should().notBeAnnotatedWith(InjectInstance.class)
            .andShould().notBeAnnotatedWith(InjectSet.class);

    /** Verwaltete Klassen werden nie mit {@code new} gebaut; ausgenommen ist der implizite {@code super()}-Aufruf in Unterklassen. */
    @ArchTest
    static final ArchRule noNewOfManagedClasses = noClasses().should().callConstructorWhere(
            new DescribedPredicate<JavaConstructorCall>("the target is a managed class (not a super constructor call)") {
                @Override
                public boolean test(JavaConstructorCall call) {
                    return call.getTargetOwner().isAnnotatedWith(Injectable.class)
                            && !call.getOriginOwner().isAssignableTo(call.getTargetOwner().getName());
                }
            });

    private static ArchCondition<JavaClass> onlyOriginGuardCallsCsrfValidation() {
        return new ArchCondition<>("call CsrfProtection.requireValid only from OriginGuard") {
            @Override
            public void check(JavaClass javaClass, ConditionEvents events) {
                javaClass.getMethodCallsFromSelf().stream()
                        .filter(call -> call.getTargetOwner().getName()
                                .equals(HTTP_SECURITY + ".CsrfProtection"))
                        .filter(call -> call.getName().equals("requireValid"))
                        .filter(call -> !javaClass.getName().equals(HTTP_SECURITY + ".OriginGuard"))
                        .forEach(call -> events.add(SimpleConditionEvent.violated(javaClass,
                                javaClass.getName() + " ruft CsrfProtection.requireValid auf")));
            }
        };
    }

    private static ArchCondition<JavaClass> notDependOnOtherHttpFeature() {
        return new ArchCondition<>("not depend on other HTTP feature packages or the HTTP root") {
            @Override
            public void check(JavaClass javaClass, ConditionEvents events) {
                String originPackage = javaClass.getPackageName();
                String originFeature = HTTP_FEATURE_PACKAGES.stream()
                        .filter(feature -> originPackage.equals(feature) || originPackage.startsWith(feature + "."))
                        .findFirst().orElse(null);
                if (originFeature == null) return;
                for (var dependency : javaClass.getDirectDependenciesFromSelf()) {
                    JavaClass target = dependency.getTargetClass();
                    String targetPackage = target.getPackageName();
                    String targetFeature = HTTP_FEATURE_PACKAGES.stream()
                            .filter(feature -> targetPackage.equals(feature) || targetPackage.startsWith(feature + "."))
                            .findFirst().orElse(null);
                    if (targetPackage.equals(HTTP) || (targetFeature != null && !targetFeature.equals(originFeature))) {
                        events.add(SimpleConditionEvent.violated(javaClass,
                                javaClass.getName() + " haengt von " + target.getName() + " ab"));
                    }
                }
            }
        };
    }

    private static ArchCondition<JavaClass> readSessionTokenValueOnlyAtBoundaries() {
        return new ArchCondition<>("read SessionToken.value only at cookie, CSRF, and security-library boundaries") {
            @Override
            public void check(JavaClass javaClass, ConditionEvents events) {
                javaClass.getMethodCallsFromSelf().stream()
                        .filter(call -> isSessionTokenValueAccess(call.getTargetOwner().getName(), call.getName()))
                        .filter(call -> !Set.of(
                                HTTP_SECURITY + ".SessionCookies",
                                HTTP_SECURITY + ".CsrfProtection",
                                "de.oopexpert.checkit.adapters.outbound.security.LibraryAuthentication")
                                .contains(javaClass.getName()))
                        .forEach(call -> events.add(SimpleConditionEvent.violated(javaClass,
                                javaClass.getName() + " liest den Rohwert eines SessionToken")));

                javaClass.getMethodReferencesFromSelf().stream()
                        .filter(reference -> isSessionTokenValueAccess(reference.getTarget().getOwner().getName(),
                                reference.getTarget().getName()))
                        .filter(reference -> !Set.of(
                                HTTP_SECURITY + ".SessionCookies",
                                HTTP_SECURITY + ".CsrfProtection",
                                "de.oopexpert.checkit.adapters.outbound.security.LibraryAuthentication")
                                .contains(javaClass.getName()))
                        .forEach(reference -> events.add(SimpleConditionEvent.violated(javaClass,
                                javaClass.getName() + " referenziert SessionToken.value als Methodenreferenz")));
            }
        };
    }

    private static boolean isSessionTokenValueAccess(String owner, String methodName) {
        return owner.equals("de.oopexpert.checkit.domain.identity.SessionToken") && methodName.equals("value");
    }

    private static ArchCondition<JavaClass> notExposeSessionTokenStrings() {
        return new ArchCondition<>("use SessionToken rather than String for session-token contracts "
                + "(heuristic: inspect known session-token operation names across ports, services and security/HTTP adapters; "
                + "exclude only the three raw-value boundary classes)") {
            @Override
            public void check(JavaClass javaClass, ConditionEvents events) {
                javaClass.getMethods().stream()
                        .filter(method -> Set.of("bind", "issueToken", "revoke", "logout", "session", "setSession")
                                .contains(method.getName()))
                        .filter(method -> !Set.of(
                                HTTP_SECURITY + ".SessionCookies",
                                HTTP_SECURITY + ".CsrfProtection",
                                "de.oopexpert.checkit.adapters.outbound.security.LibraryAuthentication")
                                .contains(javaClass.getName()))
                        .filter(method -> method.getRawReturnType().isEquivalentTo(String.class)
                                || method.getRawParameterTypes().stream().anyMatch(type -> type.isEquivalentTo(String.class)))
                        .forEach(method -> events.add(SimpleConditionEvent.violated(javaClass,
                                javaClass.getName() + "." + method.getName() + " verwendet String fuer ein Sitzungstoken")));
            }
        };
    }

    private static ArchCondition<JavaClass> notExposeSessionTokenInHttpTypes() {
        return new ArchCondition<>("not expose SessionToken in HTTP record DTO fields or signatures") {
            @Override
            public void check(JavaClass javaClass, ConditionEvents events) {
                if (!javaClass.isRecord()) return;
                javaClass.getFields().stream()
                        .filter(field -> isSessionTokenType(field.getRawType()))
                        .forEach(field -> events.add(SimpleConditionEvent.violated(javaClass,
                                javaClass.getName() + " exposes SessionToken field " + field.getName())));
                javaClass.getMethods().stream()
                        .filter(method -> isSessionTokenType(method.getRawReturnType())
                                || method.getRawParameterTypes().stream().anyMatch(ArchitectureTest::isSessionTokenType))
                        .forEach(method -> events.add(SimpleConditionEvent.violated(javaClass,
                                javaClass.getName() + "." + method.getName() + " exposes SessionToken in an HTTP signature")));
            }
        };
    }

    private static boolean isSessionTokenType(JavaClass javaClass) {
        return javaClass.getName().equals("de.oopexpert.checkit.domain.identity.SessionToken");
    }

    // ---------------------------------------------------------------- Bedingungen

    private static ArchCondition<JavaClass> bePortClasses() {
        return new ArchCondition<>("be a concrete @Injectable(profiles = \"port\") class") {
            @Override
            public void check(JavaClass javaClass, ConditionEvents events) {
                boolean isPort = javaClass.isAnnotatedWith(Injectable.class)
                        && !javaClass.getModifiers().contains(JavaModifier.ABSTRACT)
                        && Arrays.equals(javaClass.getAnnotationOfType(Injectable.class).profiles(), new String[] {"port"});
                if (!isPort) {
                    events.add(SimpleConditionEvent.violated(javaClass,
                            javaClass.getName() + " liegt im Wurzelpackage, ist aber kein Port"));
                }
            }
        };
    }

    private static ArchCondition<JavaClass> haveExactlyOneConstructor() {
        return new ArchCondition<>("have exactly one constructor") {
            @Override
            public void check(JavaClass javaClass, ConditionEvents events) {
                int count = javaClass.getConstructors().size();
                if (count != 1) {
                    events.add(SimpleConditionEvent.violated(javaClass,
                            javaClass.getName() + " hat " + count + " Konstruktoren"));
                }
            }
        };
    }

    private static ArchCondition<JavaClass> haveGlobalScope() {
        return new ArchCondition<>("use Scope.GLOBAL") {
            @Override
            public void check(JavaClass javaClass, ConditionEvents events) {
                Scope scope = javaClass.getAnnotationOfType(Injectable.class).scope();
                if (scope != Scope.GLOBAL) {
                    events.add(SimpleConditionEvent.violated(javaClass,
                            javaClass.getName() + " verwendet Scope " + scope));
                }
            }
        };
    }
}
