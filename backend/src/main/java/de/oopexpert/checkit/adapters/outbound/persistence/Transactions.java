package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import java.sql.Connection;
import java.sql.SQLException;

/** Small JDBC transaction boundary for one persistence-port operation. */
final class Transactions {
    private Transactions() { }

    static <T> T run(DataSourcePort source, Work<T> work) throws SQLException {
        try (Connection connection = source.dataSource().getConnection()) {
            Throwable failure = null;
            try {
                connection.setAutoCommit(false);
                T result = work.run(connection);
                connection.commit();
                return result;
            } catch (SQLException | RuntimeException | Error thrown) {
                failure = thrown;
                try {
                    connection.rollback();
                } catch (SQLException rollbackFailure) {
                    thrown.addSuppressed(rollbackFailure);
                }
                throw thrown;
            } finally {
                try {
                    connection.setAutoCommit(true);
                } catch (SQLException resetFailure) {
                    if (failure != null) failure.addSuppressed(resetFailure);
                    else throw resetFailure;
                }
            }
        }
    }

    static <T> T runReadOnly(DataSourcePort source, Work<T> work) throws SQLException {
        try (Connection connection = source.dataSource().getConnection()) {
            Throwable failure = null;
            try {
                connection.setTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
                connection.setReadOnly(true);
                connection.setAutoCommit(false);
                T result = work.run(connection);
                connection.commit();
                return result;
            } catch (SQLException | RuntimeException thrown) {
                failure = thrown;
                try {
                    connection.rollback();
                } catch (SQLException rollbackFailure) {
                    thrown.addSuppressed(rollbackFailure);
                }
                throw thrown;
            } finally {
                try {
                    connection.setAutoCommit(true);
                    connection.setReadOnly(false);
                    connection.setTransactionIsolation(Connection.TRANSACTION_READ_COMMITTED);
                } catch (SQLException resetFailure) {
                    if (failure != null) failure.addSuppressed(resetFailure);
                    else throw resetFailure;
                }
            }
        }
    }

    /**
     * Runs a writing snapshot transaction. Isolation must be reset because pooled connections otherwise leak
     * REPEATABLE READ into the next borrower.
     */
    static <T> T runSnapshot(DataSourcePort source, Work<T> work) throws SQLException {
        try (Connection connection = source.dataSource().getConnection()) {
            Throwable failure = null;
            try {
                connection.setTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
                connection.setAutoCommit(false);
                T result = work.run(connection);
                connection.commit();
                return result;
            } catch (SQLException | RuntimeException | Error thrown) {
                failure = thrown;
                try {
                    connection.rollback();
                } catch (SQLException rollbackFailure) {
                    thrown.addSuppressed(rollbackFailure);
                }
                throw thrown;
            } finally {
                try {
                    connection.setAutoCommit(true);
                    connection.setTransactionIsolation(Connection.TRANSACTION_READ_COMMITTED);
                } catch (SQLException resetFailure) {
                    if (failure != null) failure.addSuppressed(resetFailure);
                    else throw resetFailure;
                }
            }
        }
    }

    static RuntimeException removalFailure(SQLException failure) {
        if ("23001".equals(failure.getSQLState()) || "23503".equals(failure.getSQLState())) {
            return new ReferenceRestrictedException();
        }
        return new IllegalStateException("Persistence removal failed", failure);
    }

    @FunctionalInterface
    interface Work<T> {
        T run(Connection connection) throws SQLException;
    }
}
