package de.oopexpert.checkit;

import de.oopexpert.oopdi.annotation.Injectable;
import javax.sql.DataSource;

@Injectable(profiles = "port")
public class DataSourcePort {

    public DataSourcePort() {
    }

    public DataSource dataSource() {
        throw new UnsupportedOperationException();
    }

}
