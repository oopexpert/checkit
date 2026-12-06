package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.ClientExistencePort;
import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "test")
public class FakeLibrarySecurity extends LibrarySecurity {
    public FakeLibrarySecurity(DataSourcePort dataSource, ClientExistencePort clients, Settings settings) {
        super(dataSource, clients, settings);
    }
    @Override public void initialize() { }
}
