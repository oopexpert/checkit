package de.oopexpert.checkit.adapters.outbound.persistence;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import de.oopexpert.checkit.ResolverDataSourcePort;
import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.oopdi.annotation.Injectable;
import de.oopexpert.oopdi.annotation.PostConstruct;
import de.oopexpert.oopdi.annotation.PreDestroy;
import javax.sql.DataSource;

@Injectable(profiles = "prod")
public class HikariResolverDataSource extends ResolverDataSourcePort {
    static final int MAX_POOL_SIZE = 2;
    private final Settings settings;
    private HikariDataSource dataSource;

    public HikariResolverDataSource(Settings settings) { this.settings = settings; }

    @PostConstruct
    void openPool() {
        HikariConfig config = new HikariConfig();
        config.setPoolName("checkit-client-resolver");
        config.setJdbcUrl(settings.require(Settings.DB_URL));
        config.setUsername(settings.require(Settings.DB_USER));
        config.setPassword(settings.require(Settings.DB_PASSWORD));
        config.setMaximumPoolSize(MAX_POOL_SIZE);
        config.setMinimumIdle(0);
        config.setConnectionTimeout(2000);
        config.setInitializationFailTimeout(-1);
        config.addDataSourceProperty("connectTimeout", "2");
        config.addDataSourceProperty("socketTimeout", "30");
        config.addDataSourceProperty("ApplicationName", "checkit-client-resolver");
        dataSource = new HikariDataSource(config);
    }

    @PreDestroy
    void closePool() {
        if (dataSource != null) dataSource.close();
    }

    @Override public DataSource dataSource() { return dataSource; }
}
