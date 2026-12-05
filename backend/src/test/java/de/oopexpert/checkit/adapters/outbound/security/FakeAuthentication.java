package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "test")
public class FakeAuthentication extends AuthenticationPort {
    public FakeAuthentication() { }
    @Override public AuthenticatedUser login(String username, String password) { return new AuthenticatedUser(username, false, false); }
    @Override public boolean bind(String token) { return false; }
    @Override public AuthenticatedUser currentUser() { throw new UnsupportedOperationException(); }
    @Override public void logout() { }
    @Override public String issueToken() { return "test-session-token"; }
    @Override public String currentToken() { return null; }
    @Override public void revoke(String token) { }
}
