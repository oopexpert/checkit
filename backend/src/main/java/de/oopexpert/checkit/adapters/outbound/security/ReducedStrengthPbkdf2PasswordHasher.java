package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.security.ports.outbound.PasswordHasherPort;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.security.spec.InvalidKeySpecException;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/** PBKDF2 hasher intended only for explicitly configured smoke-test stacks. */
public class ReducedStrengthPbkdf2PasswordHasher implements PasswordHasherPort {

    private static final String ALGORITHM = "PBKDF2WithHmacSHA256";
    private static final String PREFIX = "pbkdf2";
    private static final int MIN_ITERATIONS = 1000;
    private static final int MAX_ITERATIONS = 599999;
    private static final int MAX_STORED_ITERATIONS = 5_000_000;
    private static final int KEY_LENGTH_BITS = 256;
    private static final int SALT_LENGTH_BYTES = 16;

    private final int iterations;
    private final SecureRandom secureRandom = new SecureRandom();

    public ReducedStrengthPbkdf2PasswordHasher(int iterations) {
        if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) {
            throw new IllegalArgumentException("iterations outside the allowed range");
        }
        this.iterations = iterations;
    }

    int iterations() {
        return iterations;
    }

    @Override
    public String hash(String rawPassword) {
        if (rawPassword == null || rawPassword.isBlank()) {
            throw new IllegalArgumentException("rawPassword must not be blank");
        }
        byte[] salt = new byte[SALT_LENGTH_BYTES];
        secureRandom.nextBytes(salt);
        char[] password = rawPassword.toCharArray();
        try {
            byte[] derived = derive(password, salt, iterations, KEY_LENGTH_BITS);
            return PREFIX + '$' + iterations + '$' + Base64.getEncoder().encodeToString(salt) + '$'
                    + Base64.getEncoder().encodeToString(derived);
        } finally {
            Arrays.fill(password, '\0');
        }
    }

    @Override
    public boolean matches(String rawPassword, String encodedPassword) {
        if (rawPassword == null || encodedPassword == null) {
            return false;
        }
        String[] parts = encodedPassword.split("\\$", -1);
        if (parts.length != 4 || !PREFIX.equals(parts[0])) {
            return false;
        }
        try {
            int storedIterations = Integer.parseInt(parts[1]);
            if (storedIterations <= 0 || storedIterations > MAX_STORED_ITERATIONS) {
                return false;
            }
            byte[] salt = Base64.getDecoder().decode(parts[2]);
            byte[] expected = Base64.getDecoder().decode(parts[3]);
            if (salt.length == 0 || expected.length == 0) {
                return false;
            }
            char[] password = rawPassword.toCharArray();
            try {
                byte[] actual = derive(password, salt, storedIterations, expected.length * 8);
                return MessageDigest.isEqual(expected, actual);
            } finally {
                Arrays.fill(password, '\0');
            }
        } catch (IllegalArgumentException invalidHash) {
            return false;
        }
    }

    @Override
    public boolean needsRehash(String encodedPassword) {
        if (encodedPassword == null) {
            return false;
        }
        String[] parts = encodedPassword.split("\\$", -1);
        if (parts.length != 4 || !PREFIX.equals(parts[0])) {
            return false;
        }
        try {
            return Integer.parseInt(parts[1]) < iterations;
        } catch (NumberFormatException invalidIterations) {
            return false;
        }
    }

    private static byte[] derive(char[] password, byte[] salt, int iterations, int keyLengthBits) {
        PBEKeySpec spec = new PBEKeySpec(password, salt, iterations, keyLengthBits);
        try {
            return SecretKeyFactory.getInstance(ALGORITHM).generateSecret(spec).getEncoded();
        } catch (NoSuchAlgorithmException | InvalidKeySpecException failure) {
            throw new IllegalStateException("Password hashing failed.", failure);
        } finally {
            spec.clearPassword();
        }
    }
}
