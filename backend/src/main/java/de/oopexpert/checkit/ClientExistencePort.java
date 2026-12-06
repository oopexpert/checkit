package de.oopexpert.checkit;

import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "port")
public class ClientExistencePort {
    public ClientExistencePort() { }

    public boolean exists(long clientId) { throw new UnsupportedOperationException(); }
}
