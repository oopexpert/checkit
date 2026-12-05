package de.oopexpert.checkit.support;

/** Verbindungsdaten einer frischen Testdatenbank. */
public record TestDatabase(String host, int port, String database, String user, String password) {

    public String jdbcUrl() {
        return jdbcUrl(host, port);
    }

    /** JDBC-Adresse ueber einen anderen Endpunkt (z. B. ein {@link TcpRelay}). */
    public String jdbcUrl(String otherHost, int otherPort) {
        return "jdbc:postgresql://" + otherHost + ":" + otherPort + "/" + database;
    }
}
