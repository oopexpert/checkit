package de.oopexpert.checkit.domain.release;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

public final class ChangeToken {
    private ChangeToken() { }

    public static String of(String schemaDigest, String profileDigest, String profileName) {
        String content = schemaDigest.length() + ":" + schemaDigest + profileDigest.length() + ":" + profileDigest
                + profileName.length() + ":" + profileName;
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(content.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException("SHA-256 is unavailable", impossible);
        }
    }
}
