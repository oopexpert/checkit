package de.oopexpert.checkit.application;

import de.oopexpert.checkit.domain.AuthenticatedUser;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable
public class SessionContext {

    private final AuthService auth;

    public SessionContext(AuthService auth) {
        this.auth = auth;
    }

    public boolean bind(String token) {
        return auth.bind(token);
    }

    public void unbind() {
        auth.unbind();
    }

    public AuthenticatedUser currentUser() {
        return auth.currentUser();
    }

    public String currentToken() {
        return auth.currentToken();
    }

    public String usernameForCurrentSession() {
        return auth.usernameForCurrentSession();
    }
}
