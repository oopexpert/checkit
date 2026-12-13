package de.oopexpert.checkit;

import de.oopexpert.oopdi.annotation.Injectable;
import de.oopexpert.checkit.domain.identity.User;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "port")
public class UserAdministrationPort {

    public UserAdministrationPort() {
    }

    public List<User> list() { throw new UnsupportedOperationException(); }
    public Optional<User> find(String username) { throw new UnsupportedOperationException(); }
    public User create(String username, String initialPassword) { throw new UnsupportedOperationException(); }
    public void requirePasswordChange(String username, String initialPassword) { throw new UnsupportedOperationException(); }
    public void resetPassword(String username, String newInitialPassword) { throw new UnsupportedOperationException(); }
    public void delete(String username) { throw new UnsupportedOperationException(); }
}
