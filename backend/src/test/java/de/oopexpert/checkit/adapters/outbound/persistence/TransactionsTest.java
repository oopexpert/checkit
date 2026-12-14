package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;

class TransactionsTest {
    @Test
    void commitsAndClosesAndResetsAutoCommitAfterSuccess() throws Exception {
        List<String> calls = new ArrayList<>();
        Connection connection = connection(calls, null, null, null);

        String result = Transactions.run(source(connection), ignored -> "done");

        assertEquals("done", result);
        assertEquals(List.of("setAutoCommit:false", "commit", "setAutoCommit:true", "close"), calls);
    }

    @Test
    void rollsBackSqlAndRuntimeFailuresAndAlwaysClosesAndResetsAutoCommit() throws Exception {
        for (Exception failure : List.of(new SQLException("sql"), new IllegalArgumentException("runtime"))) {
            List<String> calls = new ArrayList<>();
            Connection connection = connection(calls, null, null, null);
            Throwable thrown = assertThrows(Throwable.class, () -> Transactions.run(source(connection), ignored -> {
                if (failure instanceof SQLException sql) throw sql;
                throw (RuntimeException) failure;
            }));
            if (failure instanceof SQLException) assertTrue(thrown instanceof SQLException);
            else assertSame(failure, thrown);
            assertEquals(List.of("setAutoCommit:false", "rollback", "setAutoCommit:true", "close"), calls);
        }
    }

    @Test
    void rollsBackErrorsAndAlwaysClosesAndResetsAutoCommit() throws Exception {
        AssertionError failure = new AssertionError("work error");
        List<String> calls = new ArrayList<>();
        Connection connection = connection(calls, null, null, null);

        AssertionError thrown = assertThrows(AssertionError.class,
                () -> Transactions.run(source(connection), ignored -> { throw failure; }));

        assertSame(failure, thrown);
        assertEquals(List.of("setAutoCommit:false", "rollback", "setAutoCommit:true", "close"), calls);
    }

    @Test
    void addsRollbackFailureAsSuppressedAndPreservesOriginal() throws Exception {
        SQLException original = new SQLException("work");
        SQLException rollback = new SQLException("rollback");
        List<String> calls = new ArrayList<>();
        Connection connection = connection(calls, rollback, null, null);

        SQLException thrown = assertThrows(SQLException.class,
                () -> Transactions.run(source(connection), ignored -> { throw original; }));

        assertSame(original, thrown);
        assertEquals(List.of(rollback), List.of(thrown.getSuppressed()));
        assertEquals(List.of("setAutoCommit:false", "rollback", "setAutoCommit:true", "close"), calls);
    }

    @Test
    void rollsBackWhenCommitFailsAndPreservesOriginalFailure() throws Exception {
        SQLException commitFailure = new SQLException("commit");
        List<String> calls = new ArrayList<>();
        Connection connection = connection(calls, null, null, commitFailure);

        SQLException thrown = assertThrows(SQLException.class,
                () -> Transactions.run(source(connection), ignored -> "done"));

        assertSame(commitFailure, thrown);
        assertEquals(List.of("setAutoCommit:false", "commit", "rollback", "setAutoCommit:true", "close"), calls);
    }

    @Test
    void exposesAutoCommitResetFailureAfterSuccessfulWorkAndClosesConnection() throws Exception {
        SQLException resetFailure = new SQLException("reset");
        List<String> calls = new ArrayList<>();
        Connection connection = connection(calls, null, resetFailure, null);

        SQLException thrown = assertThrows(SQLException.class,
                () -> Transactions.run(source(connection), ignored -> "done"));

        assertSame(resetFailure, thrown);
        assertEquals(List.of("setAutoCommit:false", "commit", "setAutoCommit:true", "close"), calls);
    }

    @Test
    void suppressesAutoCommitResetFailureWhenWorkAlreadyFailed() {
        SQLException workFailure = new SQLException("work");
        SQLException resetFailure = new SQLException("reset");
        List<String> calls = new ArrayList<>();
        Connection connection = connection(calls, null, resetFailure, null);

        SQLException thrown = assertThrows(SQLException.class,
                () -> Transactions.run(source(connection), ignored -> { throw workFailure; }));

        assertSame(workFailure, thrown);
        assertEquals(List.of(resetFailure), List.of(thrown.getSuppressed()));
        assertEquals(List.of("setAutoCommit:false", "rollback", "setAutoCommit:true", "close"), calls);
    }

    @Test
    void mapsRestrictAndForeignKeyRemovalFailuresButPreservesOtherSqlErrors() {
        assertTrue(Transactions.removalFailure(new SQLException("restrict", "23001")) instanceof ReferenceRestrictedException);
        assertTrue(Transactions.removalFailure(new SQLException("foreign key", "23503")) instanceof ReferenceRestrictedException);
        SQLException other = new SQLException("other", "23505");
        RuntimeException failure = Transactions.removalFailure(other);
        assertTrue(failure instanceof IllegalStateException);
        assertSame(other, failure.getCause());
    }

    private static DataSourcePort source(Connection connection) {
        DataSource dataSource = (DataSource) Proxy.newProxyInstance(DataSource.class.getClassLoader(),
                new Class<?>[] {DataSource.class}, (proxy, method, args) -> {
                    if (method.getName().equals("getConnection")) return connection;
                    return defaultValue(method.getReturnType());
                });
        return new DataSourcePort() { @Override public DataSource dataSource() { return dataSource; } };
    }

    private static Connection connection(List<String> calls, SQLException rollbackFailure, SQLException resetFailure, SQLException commitFailure) {
        return (Connection) Proxy.newProxyInstance(Connection.class.getClassLoader(), new Class<?>[] {Connection.class}, (proxy, method, args) -> {
            switch (method.getName()) {
                case "setAutoCommit" -> {
                    boolean autoCommit = (boolean) args[0];
                    calls.add("setAutoCommit:" + autoCommit);
                    if (autoCommit && resetFailure != null) throw resetFailure;
                    return null;
                }
                case "commit" -> {
                    calls.add("commit");
                    if (commitFailure != null) throw commitFailure;
                    return null;
                }
                case "rollback" -> {
                    calls.add("rollback");
                    if (rollbackFailure != null) throw rollbackFailure;
                    return null;
                }
                case "close" -> { calls.add("close"); return null; }
                default -> { return defaultValue(method.getReturnType()); }
            }
        });
    }

    private static Object defaultValue(Class<?> type) {
        if (!type.isPrimitive()) return null;
        if (type == boolean.class) return false;
        if (type == char.class) return '\0';
        return 0;
    }
}
