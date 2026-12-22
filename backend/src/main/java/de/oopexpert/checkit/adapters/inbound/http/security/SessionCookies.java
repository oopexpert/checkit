package de.oopexpert.checkit.adapters.inbound.http.security;

import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.checkit.domain.identity.SessionToken;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import io.javalin.http.Cookie;
import io.javalin.http.SameSite;

@Injectable
public class SessionCookies {
    public static final String SESSION = "checkit_session";
    public static final String CSRF = "checkit_csrf";
    public static final int SESSION_MAX_AGE = 28_800;
    private final Settings settings;
    public SessionCookies(Settings settings) { this.settings = settings; }
    public SessionToken sessionCookie(Context context) {
        String value = context.cookie(SESSION);
        return value == null ? null : new SessionToken(value);
    }
    public String csrfCookie(Context context) { return context.cookie(CSRF); }
    public void setSession(Context context, SessionToken token) {
        context.cookie(new Cookie(SESSION, token.value(), "/", SESSION_MAX_AGE, settings.cookieSecure(), true, null, SameSite.STRICT));
    }
    public void setCsrf(Context context, String token) { context.cookie(new Cookie(CSRF, token, "/", -1, settings.cookieSecure(), true, null, SameSite.STRICT)); }
    public void setCsrfHeader(Context context, String token) {
        String secure = settings.cookieSecure() ? "; Secure" : "";
        context.res().addHeader("Set-Cookie", CSRF + "=" + token + "; Path=/; HttpOnly; SameSite=Strict" + secure);
    }
    public void clearSession(Context context) { clear(context, SESSION); }
    public void clearCsrf(Context context) { clear(context, CSRF); }

    private void clear(Context context, String name) {
        String secure = settings.cookieSecure() ? "; Secure" : "";
        context.res().addHeader("Set-Cookie", name + "=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict" + secure);
    }
}
