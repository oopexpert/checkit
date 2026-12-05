package de.oopexpert.checkit.bootstrap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.adapters.outbound.persistence.DatabaseNotReadyException;
import de.oopexpert.checkit.adapters.shared.ConfigurationException;
import java.lang.reflect.InvocationTargetException;
import org.junit.jupiter.api.Test;

class StartupFailureMessageTest {

    @Test
    void showsMessageOfStartupExceptionEvenWhenWrappedByProxy() {
        Throwable wrapped = new InvocationTargetException(new DatabaseNotReadyException("Datenbank nach 3 s nicht erreichbar"));

        assertEquals("Start abgebrochen: Datenbank nach 3 s nicht erreichbar", StartupFailureMessage.describe(wrapped));
    }

    @Test
    void findsStartupExceptionDeepInTheCauseChain() {
        Throwable chain = new RuntimeException("Bean nicht erstellt",
                new IllegalStateException("PostConstruct", new ConfigurationException("Pflichteinstellungen fehlen: CHECKIT_DB_URL")));

        assertTrue(StartupFailureMessage.describe(chain).contains("CHECKIT_DB_URL"));
    }

    @Test
    void unknownFailuresShowOnlyTheClassName() {
        Throwable unknown = new RuntimeException("jdbc:postgresql://host/db user=x password=geheim",
                new java.net.BindException("Address already in use: geheim"));

        String message = StartupFailureMessage.describe(unknown);

        assertEquals("Start abgebrochen: unerwarteter Fehler (java.net.BindException)", message);
        assertFalse(message.contains("geheim"));
    }
}
