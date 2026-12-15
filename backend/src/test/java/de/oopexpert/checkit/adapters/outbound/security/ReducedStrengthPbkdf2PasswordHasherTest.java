package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.security.adapters.outbound.inmemory.Pbkdf2PasswordHasher;
import org.junit.jupiter.api.Test;

class ReducedStrengthPbkdf2PasswordHasherTest {

    private static final String PASSWORD = "Dummy-Hasher-Password-1";

    @Test
    void reducedAndLibraryHashFormatsAreCompatibleInBothDirections() {
        ReducedStrengthPbkdf2PasswordHasher reduced = new ReducedStrengthPbkdf2PasswordHasher(1000);
        Pbkdf2PasswordHasher standard = new Pbkdf2PasswordHasher();

        assertTrue(reduced.matches(PASSWORD, standard.hash(PASSWORD)));
        assertTrue(standard.matches(PASSWORD, reduced.hash(PASSWORD)));
        assertFalse(reduced.matches("Dummy-Wrong-Password-2", reduced.hash(PASSWORD)));
        assertThrows(IllegalArgumentException.class, () -> reduced.hash(null));
        assertFalse(reduced.matches(null, reduced.hash(PASSWORD)));
        assertFalse(reduced.matches(PASSWORD, null));
        assertFalse(reduced.matches(PASSWORD, "invalid"));
        assertFalse(reduced.matches(PASSWORD, "pbkdf2$5000001$c2FsdA$aGFzaA"));
    }

    @Test
    void needsRehashUsesConfiguredStrengthAndInvalidValuesAreRejected() {
        ReducedStrengthPbkdf2PasswordHasher reduced = new ReducedStrengthPbkdf2PasswordHasher(1000);
        String lowHash = reduced.hash(PASSWORD);
        assertFalse(reduced.needsRehash(lowHash));
        assertTrue(new ReducedStrengthPbkdf2PasswordHasher(2000).needsRehash(lowHash));
        assertFalse(reduced.needsRehash("pbkdf2$600000$c2FsdA$aGFzaA"));
        assertFalse(reduced.needsRehash("not-a-hash"));
        assertTrue(new Pbkdf2PasswordHasher().needsRehash(lowHash));
        assertThrows(IllegalArgumentException.class, () -> reduced.hash(" "));
        assertThrows(IllegalArgumentException.class, () -> new ReducedStrengthPbkdf2PasswordHasher(999));
        assertThrows(IllegalArgumentException.class, () -> new ReducedStrengthPbkdf2PasswordHasher(600000));
        assertTrue(!reduced.hash(PASSWORD).equals(lowHash), "Salt muss je Hash verschieden sein");
    }
}
