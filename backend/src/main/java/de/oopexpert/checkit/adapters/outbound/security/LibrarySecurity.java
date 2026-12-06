package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.ClientExistencePort;
import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.oopdi.annotation.Injectable;
import de.oopexpert.security.bootstrap.SecurityAssembly;
import de.oopexpert.security.bootstrap.SecurityConfig;
import de.oopexpert.security.ports.inbound.SecurityUseCase;
import de.oopexpert.security.ports.outbound.SessionTokenPort;

@Injectable(profiles = "prod")
public class LibrarySecurity {

    private final DataSourcePort dataSource;
    private final ClientExistencePort clientExistence;
    private final Settings settings;
    private SecurityAssembly assembly;
    private de.oopexpert.security.ports.inbound.SecurityUseCase useCase;
    private de.oopexpert.security.ports.outbound.SessionTokenPort tokens;
    private de.oopexpert.security.domain.model.ids.SecuredObjectId rootTarget;

    public LibrarySecurity(DataSourcePort dataSource, ClientExistencePort clientExistence, Settings settings) {
        this.dataSource = dataSource;
        this.clientExistence = clientExistence;
        this.settings = settings;
    }

    public void initialize() {
        initialize(SecurityConfig.defaults().withInitialAdminPassword(settings.securityAdminPassword())
                .withDataSource(dataSource.dataSource(), new JdbcBusinessObjectResolver(clientExistence))
                .withPasswordHasher(testHasher()));
    }

    private de.oopexpert.security.ports.outbound.PasswordHasherPort testHasher() {
        try {
            Class<?> type = Class.forName("de.oopexpert.checkit.support.TestPasswordHasher");
            if (!Boolean.TRUE.equals(type.getMethod("enabled").invoke(null))) return null;
            return (de.oopexpert.security.ports.outbound.PasswordHasherPort) type.getConstructor().newInstance();
        } catch (ClassNotFoundException ignored) {
            return null;
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("Test security configuration unavailable");
        }
    }

    void initialize(SecurityConfig config) {
        if (assembly != null) return;
        assembly = SecurityAssembly.create(config);
        useCase = assembly.useCase();
        tokens = assembly.sessionTokens().orElseThrow();
        rootTarget = assembly.rootTarget();
    }

    SecurityUseCase useCase() {
        return useCase;
    }

    SessionTokenPort tokens() {
        return tokens;
    }

    de.oopexpert.security.domain.model.ids.SecuredObjectId rootTarget() {
        return rootTarget;
    }
}
