package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;

import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.checkit.support.TestPasswordHasher;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class LibrarySecurityHasherSelectionTest {

    @AfterEach
    void clearOverride() {
        System.clearProperty(Settings.PASSWORD_HASH_ITERATIONS);
    }

    @Test
    void testHasherHasPriorityOverReducedOverride() {
        System.setProperty(Settings.PASSWORD_HASH_ITERATIONS, "1000");
        TestPasswordHasher testHasher = new TestPasswordHasher();

        assertSame(testHasher, LibrarySecurity.selectPasswordHasher(new Settings(), testHasher));
    }

    @Test
    void overrideSelectsReducedHasherAndMissingOverrideUsesLibraryDefault() {
        System.setProperty(Settings.PASSWORD_HASH_ITERATIONS, "1234");
        ReducedStrengthPbkdf2PasswordHasher reduced = assertInstanceOf(ReducedStrengthPbkdf2PasswordHasher.class,
                LibrarySecurity.selectPasswordHasher(new Settings(), null));
        org.junit.jupiter.api.Assertions.assertEquals(1234, reduced.iterations());

        System.clearProperty(Settings.PASSWORD_HASH_ITERATIONS);
        assertNull(LibrarySecurity.selectPasswordHasher(new Settings(), null));
    }
}
