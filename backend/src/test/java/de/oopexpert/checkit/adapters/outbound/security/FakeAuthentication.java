package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.identity.SessionToken;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Injectable(profiles = "test")
public class FakeAuthentication extends AuthenticationPort {
    private final Map<String, String> sessions = new ConcurrentHashMap<>();
    private final ThreadLocal<String> currentUsername = new ThreadLocal<>();
    private final ThreadLocal<String> pendingUsername = new ThreadLocal<>();

    public FakeAuthentication() { }
    @Override public AuthenticatedUser login(String username, String password) {
        pendingUsername.set(username);
        return user(username);
    }
    @Override public boolean bind(SessionToken token) {
        String username = sessions.get(token.value());
        if (username == null) return false;
        currentUsername.set(username);
        return true;
    }
    @Override public AuthenticatedUser currentUser() {
        String username = currentUsername.get();
        if (username == null) throw new IllegalStateException("No test session bound");
        return user(username);
    }
    @Override public void logout() { pendingUsername.remove(); currentUsername.remove(); }
    @Override public void unbind() { currentUsername.remove(); }
    @Override public SessionToken issueToken() {
        String username = pendingUsername.get();
        if (username == null) throw new IllegalStateException("No test login pending");
        String token = UUID.randomUUID().toString();
        sessions.put(token, username);
        return new SessionToken(token);
    }
    @Override public String usernameForCurrentSession() { return currentUser().username(); }
    @Override public void revoke(SessionToken token) { if (token != null) sessions.remove(token.value()); }

    private static AuthenticatedUser user(String username) {
        boolean administrator = AuthenticationPort.SYSTEM_ADMIN_USERNAME.equals(username)
                || username.equals("password-change-required-admin");
        boolean passwordChangeRequired = username.equals("password-change-required-admin");
        return new AuthenticatedUser(username, passwordChangeRequired, administrator,
                administrator && !passwordChangeRequired);
    }
}
