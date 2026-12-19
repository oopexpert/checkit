package de.oopexpert.checkit;

import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;

@Injectable(profiles = "test")
public class FakeClientExistence extends ClientExistencePort {
    @Override public boolean exists(long clientId) { return false; }
    @Override public List<Long> allIds() { return List.of(); }
}
