package de.oopexpert.checkit.support;

import de.oopexpert.security.ports.outbound.PasswordHasherPort;

/** Schneller Passwort-Hasher nur fuer Tests (kein Sicherheitsniveau, kein Produktionscode). */
public class TestPasswordHasher implements PasswordHasherPort {

    private static volatile boolean enabled;

    public TestPasswordHasher() { }

    public static boolean enabled() { return enabled; }
    public static void enabled(boolean value) { enabled = value; }

    private static final String PREFIX = "test-hash:";

    @Override
    public String hash(String rawPassword) {
        return PREFIX + new StringBuilder(rawPassword).reverse();
    }

    @Override
    public boolean matches(String rawPassword, String storedHash) {
        return hash(rawPassword).equals(storedHash);
    }
}
