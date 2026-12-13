package de.oopexpert.checkit.application;

import de.oopexpert.checkit.domain.identity.AuthenticatedUser;
import de.oopexpert.checkit.domain.identity.SessionToken;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable
public class SessionContext {

    private final AuthService auth;

    public SessionContext(AuthService auth) {
        this.auth = auth;
    }

    public boolean bind(SessionToken token) {
        return auth.bind(token);
    }

    public void unbind() {
        auth.unbind();
    }

    public AuthenticatedUser currentUser() {
        return auth.currentUser();
    }

    public String usernameForCurrentSession() {
        return auth.usernameForCurrentSession();
    }
}
