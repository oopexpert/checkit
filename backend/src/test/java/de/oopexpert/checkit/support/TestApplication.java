package de.oopexpert.checkit.support;

import de.oopexpert.checkit.bootstrap.ApplicationRoot;
import de.oopexpert.checkit.adapters.inbound.http.HttpServer;
import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.FakeClientAssignment;
import de.oopexpert.checkit.FakeClientRepository;
import de.oopexpert.checkit.FakeCategoryRepository;
import de.oopexpert.oopdi.OOPDI;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.List;

/**
 * Startet die Anwendung im Profil {@code prod} wie {@code Main}, aber mit Testkonfiguration (Systemeigenschaften, HTTP auf
 * Port 0) und liefert den tatsaechlichen HTTP-Port. {@link #close()} stellt die Systemeigenschaften wieder her.
 */
public class TestApplication implements AutoCloseable {

    private final Map<String, String> previousProperties = new LinkedHashMap<>();
    private final OOPDI<ApplicationRoot> container;
    private ApplicationRoot root;
    private boolean shared;
    public TestApplication(Map<String, String> settings) {
        this(settings, "prod");
    }

    private TestApplication(Map<String, String> settings, String profile) {
        TestPasswordHasher.enabled(true);
        settings.forEach((key, value) -> {
            previousProperties.put(key, System.getProperty(key));
            System.setProperty(key, value);
        });
        container = new OOPDI<>(ApplicationRoot.class, profile);
        container.startup();
        container.validate();
    }

    public static Map<String, String> settingsFor(String jdbcUrl, String user, String password) {
        Map<String, String> settings = new LinkedHashMap<>();
        settings.put("CHECKIT_DB_URL", jdbcUrl);
        settings.put("CHECKIT_DB_USER", user);
        settings.put("CHECKIT_DB_PASSWORD", password);
        settings.put("SECURITY_ADMIN_PASSWORD", "Dummy-Initial-Admin-Password-1");
        settings.put("CHECKIT_HTTP_HOST", "127.0.0.1");
        settings.put("CHECKIT_HTTP_PORT", "0");
        return settings;
    }

    public static TestApplication started(Map<String, String> settings) {
        TestApplication application = new TestApplication(settings);
        try {
            application.start();
        } catch (RuntimeException e) {
            application.close();
            throw e;
        }
        return application;
    }

    private static TestApplication sharedSlice;

    /**
     * Liefert den JVM-weit einmal gestarteten Container des Profils {@code test} (Fakes, HTTP auf Port 0). Ein Start kostete
     * mit oopdi 2.0.0 ca. 8 s (2026-12-09), mit wachsender Klassenzahl zuletzt 30 bis 45 s (Klassenpfad-Scan je Container);
     * oopdi 2.1.0 (Paket-Cache, Jar-Index, keine Rekursion) bringt ihn auf 1 bis 3 s. Trotzdem teilen sich alle Slice-Klassen
     * einen Container. Jede Abholung setzt alle Fakes mit {@code reset()} zurueck; Klassen duerfen sich nicht auf Zustand einer
     * anderen verlassen. {@link #close()} beendet den geteilten Container nicht, das erledigt ein Shutdown-Hook.
     */
    public static synchronized TestApplication slice() {
        if (sharedSlice == null) {
            sharedSlice = startSlice();
            sharedSlice.shared = true;
            TestApplication toClose = sharedSlice;
            Runtime.getRuntime().addShutdownHook(new Thread(toClose::closeNow, "test-application-shutdown"));
        }
        TestPasswordHasher.enabled(true);
        sharedSlice.resetFakes();
        return sharedSlice;
    }

    private static TestApplication startSlice() {
        Map<String, String> settings = new LinkedHashMap<>();
        settings.put("CHECKIT_DB_URL", "jdbc:postgresql://127.0.0.1:1/checkit_slice_unused");
        settings.put("CHECKIT_DB_USER", "slice-unused");
        settings.put("CHECKIT_DB_PASSWORD", "slice-unused");
        settings.put("SECURITY_ADMIN_PASSWORD", "Dummy-Slice-Admin-Password-1");
        settings.put("CHECKIT_HTTP_HOST", "127.0.0.1");
        settings.put("CHECKIT_HTTP_PORT", "0");
        settings.put("CHECKIT_CSRF_SECRET", "Dummy-Slice-CSRF-secret-123456789");
        return started(settings, "test");
    }

    private void resetFakes() {
        clientRepository().reset();
        categoryRepository().reset();
        categoryTypeRepository().reset();
        checkElementTypeRepository().reset();
        checkElementRepository().reset();
        unitUnderTestRepository().reset();
        checkProfileRepository().reset();
        qualityElementTypeRepository().reset();
        qualityElementRepository().reset();
        profileReleaseRepository().reset();
        checkRepository().reset();
        checkEntryRepository().reset();
        requiredRatingSource().reset();
        releaseRequiredRatingSource().reset();
        fakeClientAccess().reset();
        clientAssignment().reset();
        databaseProbe().setUp(true);
        databaseProbe().failWith(null);
    }

    private static TestApplication started(Map<String, String> settings, String profile) {
        TestApplication application = new TestApplication(settings, profile);
        try {
            application.start();
        } catch (RuntimeException e) {
            application.close();
            throw e;
        }
        return application;
    }

    public static TestApplication startedWithClassLoader(Map<String, String> settings, String profile,
            ClassLoader classLoader) {
        TestApplication application = new TestApplication(settings, profile);
        Thread thread = Thread.currentThread();
        ClassLoader previousClassLoader = thread.getContextClassLoader();
        try {
            thread.setContextClassLoader(classLoader);
            application.start();
        } catch (RuntimeException e) {
            application.close();
            throw e;
        } finally {
            thread.setContextClassLoader(previousClassLoader);
        }
        return application;
    }

    public void start() {
        ApplicationRoot proxy = container.getInstance(ApplicationRoot.class);
        proxy.start();
        root = proxy;
    }

    public int httpPort() {
        return root.httpPort();
    }

    public AuthenticationPort authentication() {
        return container.getInstance(AuthenticationPort.class);
    }

    public ClientAccessPort clientAccess() {
        return container.getInstance(ClientAccessPort.class);
    }

    public FakeClientRepository clientRepository() {
        return container.getInstance(FakeClientRepository.class);
    }

    public FakeCategoryRepository categoryRepository() { return container.getInstance(FakeCategoryRepository.class); }
    public de.oopexpert.checkit.FakeCheckProfileRepository checkProfileRepository() {
        return container.getInstance(de.oopexpert.checkit.FakeCheckProfileRepository.class);
    }
    public de.oopexpert.checkit.FakeQualityElementTypeRepository qualityElementTypeRepository() {
        return container.getInstance(de.oopexpert.checkit.FakeQualityElementTypeRepository.class);
    }
    public de.oopexpert.checkit.FakeQualityElementRepository qualityElementRepository() {
        return container.getInstance(de.oopexpert.checkit.FakeQualityElementRepository.class);
    }
    public de.oopexpert.checkit.FakeProfileReleaseRepository profileReleaseRepository() {
        return container.getInstance(de.oopexpert.checkit.FakeProfileReleaseRepository.class);
    }
    public de.oopexpert.checkit.FakeCheckRepository checkRepository() {
        return container.getInstance(de.oopexpert.checkit.FakeCheckRepository.class);
    }
    public de.oopexpert.checkit.FakeCheckEntryRepository checkEntryRepository() {
        return container.getInstance(de.oopexpert.checkit.FakeCheckEntryRepository.class);
    }
    public de.oopexpert.checkit.FakeRequiredRatingSource requiredRatingSource() {
        return container.getInstance(de.oopexpert.checkit.FakeRequiredRatingSource.class);
    }
    public de.oopexpert.checkit.FakeReleaseRequiredRatingSource releaseRequiredRatingSource() {
        return container.getInstance(de.oopexpert.checkit.FakeReleaseRequiredRatingSource.class);
    }
    public de.oopexpert.checkit.FakeCheckElementTypeRepository checkElementTypeRepository() { return container.getInstance(de.oopexpert.checkit.FakeCheckElementTypeRepository.class); }
    public de.oopexpert.checkit.FakeUnitUnderTestRepository unitUnderTestRepository() { return container.getInstance(de.oopexpert.checkit.FakeUnitUnderTestRepository.class); }
    public de.oopexpert.checkit.FakeCategoryTypeRepository categoryTypeRepository() { return container.getInstance(de.oopexpert.checkit.FakeCategoryTypeRepository.class); }
    public de.oopexpert.checkit.FakeCheckElementRepository checkElementRepository() { return container.getInstance(de.oopexpert.checkit.FakeCheckElementRepository.class); }
    public de.oopexpert.checkit.FakeRecentChangesPort recentChangesRepository() {
        return container.getInstance(de.oopexpert.checkit.FakeRecentChangesPort.class);
    }

    public FakeClientAssignment clientAssignment() { return container.getInstance(FakeClientAssignment.class); }

    public FakeDatabaseProbe databaseProbe() { return container.getInstance(FakeDatabaseProbe.class); }

    public de.oopexpert.checkit.adapters.outbound.security.FakeClientAccess fakeClientAccess() {
        return container.getInstance(de.oopexpert.checkit.adapters.outbound.security.FakeClientAccess.class);
    }

    public List<String> registeredRoutes() {
        return container.getInstance(HttpServer.class).registeredRoutes();
    }

    @Override
    public void close() {
        if (shared) {
            return;
        }
        closeNow();
    }

    private void closeNow() {
        try {
            if (root != null) {
                root.stop();
            }
        } finally {
            try {
                container.shutdown();
            } finally {
                previousProperties.forEach((key, value) -> {
                    if (value == null) {
                        System.clearProperty(key);
                    } else {
                        System.setProperty(key, value);
                    }
                });
                TestPasswordHasher.enabled(false);
            }
        }
    }
}
