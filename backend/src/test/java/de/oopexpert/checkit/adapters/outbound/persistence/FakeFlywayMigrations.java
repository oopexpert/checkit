package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "test")
public class FakeFlywayMigrations extends FlywayMigrations {
    public FakeFlywayMigrations(HikariDatabaseAccess databaseAccess) { super(databaseAccess); }
    @Override public int migrate() { return 0; }
}
