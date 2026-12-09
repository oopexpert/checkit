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

    public static TestApplication slice() {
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
    public de.oopexpert.checkit.FakeCheckElementTypeRepository checkElementTypeRepository() { return container.getInstance(de.oopexpert.checkit.FakeCheckElementTypeRepository.class); }
    public de.oopexpert.checkit.FakeUnitUnderTestRepository unitUnderTestRepository() { return container.getInstance(de.oopexpert.checkit.FakeUnitUnderTestRepository.class); }
    public de.oopexpert.checkit.FakeCategoryTypeRepository categoryTypeRepository() { return container.getInstance(de.oopexpert.checkit.FakeCategoryTypeRepository.class); }
    public de.oopexpert.checkit.FakeCheckElementRepository checkElementRepository() { return container.getInstance(de.oopexpert.checkit.FakeCheckElementRepository.class); }
    public de.oopexpert.checkit.FakeRecentChangesPort recentChangesRepository() {
        return container.getInstance(de.oopexpert.checkit.FakeRecentChangesPort.class);
    }

    public FakeClientAssignment clientAssignment() { return container.getInstance(FakeClientAssignment.class); }

    public de.oopexpert.checkit.adapters.outbound.security.FakeClientAccess fakeClientAccess() {
        return container.getInstance(de.oopexpert.checkit.adapters.outbound.security.FakeClientAccess.class);
    }

    public List<String> registeredRoutes() {
        return container.getInstance(HttpServer.class).registeredRoutes();
    }

    @Override
    public void close() {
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
