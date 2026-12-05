package de.oopexpert.checkit.bootstrap;

import de.oopexpert.oopdi.OOPDI;

/** Einstiegspunkt: startet das Backend im Profil {@code prod}. Jeder Startfehler fuehrt zu Exit-Code 1. */
public final class Main {

    static final String PROFILE = "prod";

    private Main() {
    }

    public static void main(String[] args) {
        try {
            OOPDI<ApplicationRoot> container = new OOPDI<>(ApplicationRoot.class, PROFILE);
            container.startup();
            container.validate();
            ApplicationRoot root = container.getInstance(ApplicationRoot.class);
            root.start();
            registerShutdownHook(root, container);
        } catch (Throwable failure) {
            System.err.println(StartupFailureMessage.describe(failure));
            System.exit(1);
        }
    }

    private static void registerShutdownHook(ApplicationRoot root, OOPDI<ApplicationRoot> container) {
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            try {
                root.stop();
            } finally {
                container.shutdown();
            }
        }, "checkit-shutdown"));
    }
}
