package de.oopexpert.checkit.bootstrap;

import de.oopexpert.checkit.adapters.shared.StartupException;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.UndeclaredThrowableException;

/** Erzeugt aus einem Startfehler eine verstaendliche Konsolenmeldung ohne Zugangsdaten und ohne Stacktrace. */
final class StartupFailureMessage {

    private StartupFailureMessage() {
    }

    static String describe(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = nextCause(cause)) {
            if (cause instanceof StartupException) {
                return "Start abgebrochen: " + cause.getMessage();
            }
        }
        return "Start abgebrochen: unerwarteter Fehler (" + rootCause(failure).getClass().getName() + ")";
    }

    private static Throwable nextCause(Throwable error) {
        if (error instanceof InvocationTargetException invocation) {
            return invocation.getTargetException();
        }
        if (error instanceof UndeclaredThrowableException undeclared) {
            return undeclared.getUndeclaredThrowable();
        }
        return error.getCause();
    }

    private static Throwable rootCause(Throwable error) {
        Throwable current = error;
        for (Throwable next = nextCause(current); next != null; next = nextCause(current)) {
            current = next;
        }
        return current;
    }
}
