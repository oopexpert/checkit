package de.oopexpert.checkit;

import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "test")
public class FakeClientExistence extends ClientExistencePort {
    @Override public boolean exists(long clientId) { return false; }
}
