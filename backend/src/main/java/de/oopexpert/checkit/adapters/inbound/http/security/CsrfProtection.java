package de.oopexpert.checkit.adapters.inbound.http.security;

import de.oopexpert.checkit.adapters.inbound.http.problem.HttpProblemException;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.checkit.application.SessionContext;
import de.oopexpert.checkit.domain.identity.SessionToken;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

@Injectable
public class CsrfProtection {
    private final SessionCookies cookies;
    private final SessionContext session;
    private final byte[] key;
    private final SecureRandom random = new SecureRandom();
    public CsrfProtection(SessionCookies cookies, SessionContext session, Settings settings) {
        this.cookies = cookies;
        this.session = session;
        String configured = settings.csrfSecretOrNull();
        byte[] generated = new byte[32];
        new SecureRandom().nextBytes(generated);
        this.key = (configured == null ? Base64.getUrlEncoder().withoutPadding().encodeToString(generated) : configured)
                .getBytes(StandardCharsets.UTF_8);
    }
    public String token(Context context) {
        String cookie = cookies.csrfCookie(context);
        if (cookie == null || cookie.isBlank()) {
            cookie = randomSecret();
            cookies.setCsrf(context, cookie);
        }
        return token(cookie, cookies.sessionCookie(context));
    }

    public String rotateAndIssue(Context context, SessionToken sessionToken) {
        String cookie = randomSecret();
        cookies.setCsrfHeader(context, cookie);
        return token(cookie, sessionToken);
    }
    public void requireValid(Context context) {
        String supplied = context.header("X-CSRF-Token");
        if (supplied == null || !MessageDigest.isEqual(token(context).getBytes(StandardCharsets.UTF_8), supplied.getBytes(StandardCharsets.UTF_8))) {
            throw new HttpProblemException(403, ErrorCodes.CSRF_INVALID);
        }
    }
    private String token(String cookie, SessionToken sessionToken) {
        return hmac("v1|" + cookie + "|" + sha256(sessionToken == null ? "" : sessionToken.value()));
    }
    private String randomSecret() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
    private String hmac(String value) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.GeneralSecurityException error) { throw new IllegalStateException("CSRF token cannot be created"); }
    }
    private static String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return java.util.HexFormat.of().formatHex(digest);
        } catch (java.security.GeneralSecurityException error) { throw new IllegalStateException("Session token cannot be hashed"); }
    }
}
