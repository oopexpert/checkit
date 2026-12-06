package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.checkit.domain.SessionToken;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "test")
public class FakeAuthentication extends AuthenticationPort {
    public FakeAuthentication() { }
    @Override public AuthenticatedUser login(String username, String password) { return new AuthenticatedUser(username, false, false, false); }
    @Override public boolean bind(SessionToken token) { return false; }
    @Override public AuthenticatedUser currentUser() { throw new UnsupportedOperationException(); }
    @Override public void logout() { }
    @Override public SessionToken issueToken() { return new SessionToken("test-session-token"); }
    @Override public void revoke(SessionToken token) { }
}
