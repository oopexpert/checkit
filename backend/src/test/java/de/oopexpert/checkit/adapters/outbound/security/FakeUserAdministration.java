package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.UserAdministrationPort;
import de.oopexpert.checkit.domain.identity.User;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "test")
public class FakeUserAdministration extends UserAdministrationPort {
    private final List<User> users = new ArrayList<>();
    public FakeUserAdministration() { }
    @Override public List<User> list() { return List.copyOf(users); }
    @Override public Optional<User> find(String username) { return users.stream().filter(user -> user.username().equals(username)).findFirst(); }
    @Override public User create(String username, String password) {
        if (find(username).isPresent()) throw new de.oopexpert.checkit.domain.shared.AlreadyExistsException("USER_ALREADY_EXISTS");
        User user = new User(username, false); users.add(user); return user;
    }
    @Override public void requirePasswordChange(String username, String password) {
        replace(username, new User(username, true));
    }
    @Override public void resetPassword(String username, String password) { replace(username, new User(username, true)); }
    @Override public void delete(String username) { users.removeIf(user -> user.username().equals(username)); }
    private void replace(String username, User replacement) {
        for (int index = 0; index < users.size(); index++) if (users.get(index).username().equals(username)) users.set(index, replacement);
    }
}
