package de.oopexpert.checkit;

import de.oopexpert.oopdi.annotation.Injectable;
import javax.sql.DataSource;

@Injectable(profiles = "test")
public class FakeResolverDataSource extends ResolverDataSourcePort {
    @Override public DataSource dataSource() { throw new UnsupportedOperationException(); }
}
