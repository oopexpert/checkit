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
            T result = null;
            try {
                connection.setAutoCommit(false);
                result = work.run(connection);
                connection.commit();
            } catch (SQLException | RuntimeException | Error thrown) {
                failure = thrown;
                try {
                    connection.rollback();
                } catch (SQLException rollbackFailure) {
                    thrown.addSuppressed(rollbackFailure);
                }
            }
            failure = resetAutoCommit(connection, failure);
            if (failure != null) throwFailure(failure);
            return result;
        }
    }

    static <T> T runReadOnly(DataSourcePort source, Work<T> work) throws SQLException {
        try (Connection connection = source.dataSource().getConnection()) {
            Throwable failure = null;
            T result = null;
            try {
                connection.setTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
                connection.setReadOnly(true);
                connection.setAutoCommit(false);
                result = work.run(connection);
                connection.commit();
            } catch (SQLException | RuntimeException | Error thrown) {
                failure = thrown;
                try {
                    connection.rollback();
                } catch (SQLException rollbackFailure) {
                    thrown.addSuppressed(rollbackFailure);
                }
            }
            failure = resetReadOnly(connection, failure);
            if (failure != null) throwFailure(failure);
            return result;
        }
    }

    /**
     * Runs a writing snapshot transaction. Isolation must be reset because pooled connections otherwise leak
     * REPEATABLE READ into the next borrower.
     */
    static <T> T runSnapshot(DataSourcePort source, Work<T> work) throws SQLException {
        try (Connection connection = source.dataSource().getConnection()) {
            Throwable failure = null;
            T result = null;
            try {
                connection.setTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
                connection.setAutoCommit(false);
                result = work.run(connection);
                connection.commit();
            } catch (SQLException | RuntimeException | Error thrown) {
                failure = thrown;
                try {
                    connection.rollback();
                } catch (SQLException rollbackFailure) {
                    thrown.addSuppressed(rollbackFailure);
                }
            }
            failure = resetSnapshot(connection, failure);
            if (failure != null) throwFailure(failure);
            return result;
        }
    }

    private static Throwable resetAutoCommit(Connection connection, Throwable failure) {
        try {
            connection.setAutoCommit(true);
        } catch (SQLException resetFailure) {
            return preserveFailure(failure, resetFailure);
        }
        return failure;
    }

    private static Throwable resetReadOnly(Connection connection, Throwable failure) {
        try {
            connection.setAutoCommit(true);
            connection.setReadOnly(false);
            connection.setTransactionIsolation(Connection.TRANSACTION_READ_COMMITTED);
        } catch (SQLException resetFailure) {
            return preserveFailure(failure, resetFailure);
        }
        return failure;
    }

    private static Throwable resetSnapshot(Connection connection, Throwable failure) {
        try {
            connection.setAutoCommit(true);
            connection.setTransactionIsolation(Connection.TRANSACTION_READ_COMMITTED);
        } catch (SQLException resetFailure) {
            return preserveFailure(failure, resetFailure);
        }
        return failure;
    }

    private static Throwable preserveFailure(Throwable failure, SQLException resetFailure) {
        if (failure == null) return resetFailure;
        failure.addSuppressed(resetFailure);
        return failure;
    }

    private static void throwFailure(Throwable failure) throws SQLException {
        if (failure instanceof SQLException sqlFailure) throw sqlFailure;
        if (failure instanceof RuntimeException runtimeFailure) throw runtimeFailure;
        if (failure instanceof Error error) throw error;
        throw new IllegalStateException("Unexpected transaction failure", failure);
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
