package de.oopexpert.checkit;

import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;

@Injectable(profiles = "port")
public class ClientExistencePort {
    public ClientExistencePort() { }

    public boolean exists(long clientId) { throw new UnsupportedOperationException(); }
    public List<Long> allIds() { throw new UnsupportedOperationException(); }
}
