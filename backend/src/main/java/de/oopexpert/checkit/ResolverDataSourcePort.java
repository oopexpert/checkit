package de.oopexpert.checkit;

import de.oopexpert.oopdi.annotation.Injectable;
import javax.sql.DataSource;

@Injectable(profiles = "port")
public class ResolverDataSourcePort {
    public ResolverDataSourcePort() { }
    public DataSource dataSource() { throw new UnsupportedOperationException(); }
}
