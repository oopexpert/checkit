package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.oopdi.annotation.Injectable;
import java.time.Duration;
import javax.sql.DataSource;

@Injectable(profiles = "test")
public class FakeHikariDatabaseAccess extends HikariDatabaseAccess {
    public FakeHikariDatabaseAccess(Settings settings) { super(settings); }
    @Override void openPool() { }
    @Override void closePool() { }
    @Override public DataSource dataSource() { return null; }
    @Override public void awaitReady(Duration timeout) { }
}
