package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.adapters.shared.Settings;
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
    public String session(Context context) { return context.cookie(SESSION); }
    public String csrf(Context context) { return context.cookie(CSRF); }
    public void setSession(Context context, String token) { context.cookie(new Cookie(SESSION, token, "/", SESSION_MAX_AGE, settings.cookieSecure(), true, null, SameSite.STRICT)); }
    public void setCsrf(Context context, String token) { context.cookie(new Cookie(CSRF, token, "/", -1, settings.cookieSecure(), true, null, SameSite.STRICT)); }
    public void clearSession(Context context) { context.cookie(new Cookie(SESSION, "", "/", 0, settings.cookieSecure(), true, null, SameSite.STRICT)); }
    public void clearCsrf(Context context) { context.cookie(new Cookie(CSRF, "", "/", 0, settings.cookieSecure(), true, null, SameSite.STRICT)); }
}
