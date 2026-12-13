package de.oopexpert.checkit.domain.identity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.support.LogCapture;
import org.junit.jupiter.api.Test;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

class SessionTokenTest {
    private static final Logger LOG = LoggerFactory.getLogger(SessionTokenTest.class);

    @Test
    void toStringNeverContainsTheValue() {
        String secret = "distinctive-session-token-secret";
        SessionToken token = new SessionToken(secret);

        assertEquals("[REDACTED]", token.toString());
        assertFalse(("Token: " + token).contains(secret));
        assertFalse(String.format("Token: %s", token).contains(secret));
        assertFalse(String.format("Token: %s", token).contains("distinctive"));

        try (LogCapture logs = new LogCapture()) {
            LOG.info("Session token {}", token);
            assertFalse(logs.text().contains(secret));
            assertFalse(logs.text().contains("distinctive"));
            assertTrue(logs.text().contains("[REDACTED]"));
        }
    }
}
