package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.UnitUnderTestRepositoryPort;
import de.oopexpert.checkit.domain.schema.UnitUnderTest;
import de.oopexpert.checkit.domain.schema.UnitUnderTestAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.UnitUnderTestName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "prod")
public class JdbcUnitUnderTestRepository extends UnitUnderTestRepositoryPort {
    private final DataSourcePort source;
    public JdbcUnitUnderTestRepository(DataSourcePort source) { this.source = source; }
    @Override public List<UnitUnderTest> findAllByClient(long clientId) {
        String sql = "SELECT u.id, u.name, u.name_key, u.category_id, c.name AS category_name, u.version FROM unit_under_test u "
                + "JOIN check_schema s ON s.id=u.check_schema_id JOIN category c ON c.id=u.category_id AND c.check_schema_id=u.check_schema_id WHERE s.client_id=?";
        try (var connection = source.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId); try (var rows = statement.executeQuery()) {
                List<UnitUnderTest> result = new ArrayList<>(); while (rows.next()) result.add(map(rows)); return List.copyOf(result);
            }
        } catch (SQLException failure) { throw persistenceFailure(failure); }
    }
    @Override public Optional<UnitUnderTest> findByNameKey(long clientId, String nameKey) {
        String sql = "SELECT u.id,u.name,u.name_key,u.category_id,c.name AS category_name,u.version FROM unit_under_test u "
                + "JOIN check_schema s ON s.id=u.check_schema_id JOIN category c ON c.id=u.category_id AND c.check_schema_id=u.check_schema_id WHERE s.client_id=? AND u.name_key=?";
        try (var connection = source.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId); statement.setString(2, nameKey); try (var row = statement.executeQuery()) {
                return row.next() ? Optional.of(map(row)) : Optional.empty();
            }
        } catch (SQLException failure) { throw persistenceFailure(failure); }
    }
    @Override public UnitUnderTest create(long clientId, long categoryId, UnitUnderTestName name, String actor) {
        String sql = "INSERT INTO unit_under_test(check_schema_id,category_id,name,name_key,created_by,updated_by) "
                + "SELECT s.id, ?, ?, ?, ?, ? FROM check_schema s WHERE s.client_id=? RETURNING id,name,name_key,version";
        try (var connection = source.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, categoryId); statement.setString(2, name.value()); statement.setString(3, name.key());
            statement.setString(4, actor); statement.setString(5, actor); statement.setLong(6, clientId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new de.oopexpert.checkit.domain.shared.NotFoundException(ErrorCodes.CLIENT_NOT_FOUND);
                long id = row.getLong("id");
                try (var lookup = connection.prepareStatement("SELECT c.name FROM unit_under_test u JOIN category c ON c.id=u.category_id AND c.check_schema_id=u.check_schema_id WHERE u.id=?")) {
                    lookup.setLong(1, id); try (var category = lookup.executeQuery()) {
                        if (!category.next()) throw new IllegalStateException("Prüfobjekt-Kategorie fehlt trotz Fremdschlüssel");
                        return new UnitUnderTest(id, name, categoryId, category.getString(1), row.getLong("version"));
                    }
                }
            }
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new UnitUnderTestAlreadyExistsException();
            if ("23503".equals(failure.getSQLState())) throw new de.oopexpert.checkit.domain.shared.ValidationException(
                    List.of(new de.oopexpert.checkit.domain.shared.FieldError("category", ErrorCodes.CATEGORY_UNKNOWN)));
            throw persistenceFailure(failure);
        }
    }
    @Override public UnitUnderTest rename(long clientId, long unitId, UnitUnderTestName name, String actor, long expectedVersion) {
        String sql = "UPDATE unit_under_test u SET name=?, name_key=?, updated_by=?, updated_at=now(), version=u.version+1 "
                + "FROM check_schema s WHERE u.check_schema_id=s.id AND s.client_id=? AND u.id=? AND u.version=? "
                + "RETURNING u.id,u.name,u.name_key,u.version,u.category_id";
        try (var connection = source.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setString(1, name.value()); statement.setString(2, name.key()); statement.setString(3, actor);
            statement.setLong(4, clientId); statement.setLong(5, unitId); statement.setLong(6, expectedVersion);
            try (var row = statement.executeQuery()) {
                if (row.next()) {
                    String categoryName;
                    try (var category = connection.prepareStatement("SELECT name FROM category WHERE id=? AND check_schema_id=(SELECT id FROM check_schema WHERE client_id=?)")) {
                        category.setLong(1, row.getLong("category_id")); category.setLong(2, clientId);
                        try (var categoryRow = category.executeQuery()) {
                            if (!categoryRow.next()) throw new IllegalStateException("Prüfobjekt-Kategorie fehlt trotz Fremdschlüssel");
                            categoryName = categoryRow.getString(1);
                        }
                    }
                    return new UnitUnderTest(row.getLong("id"), UnitUnderTestName.rehydrate(row.getString("name"), row.getString("name_key")),
                            row.getLong("category_id"), categoryName, row.getLong("version"));
                }
            }
            try (var exists = connection.prepareStatement("SELECT 1 FROM unit_under_test u JOIN check_schema s ON s.id=u.check_schema_id WHERE s.client_id=? AND u.id=?")) {
                exists.setLong(1, clientId); exists.setLong(2, unitId);
                try (var row = exists.executeQuery()) { if (!row.next()) throw new NotFoundException(ErrorCodes.UNIT_UNDER_TEST_NOT_FOUND); }
            }
            throw new VersionConflictException();
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new UnitUnderTestAlreadyExistsException();
            throw persistenceFailure(failure);
        }
    }
    @Override public void deleteWithCheckElements(long clientId, long unitId) {
        try {
            Transactions.run(source, connection -> {
                if (lockUnit(connection, clientId, unitId) == 0) throw new NotFoundException(ErrorCodes.UNIT_UNDER_TEST_NOT_FOUND);
                deleteCheckElements(connection, clientId, unitId);
                if (deleteUnit(connection, clientId, unitId) == 0) throw new NotFoundException(ErrorCodes.UNIT_UNDER_TEST_NOT_FOUND);
                return null;
            });
        } catch (SQLException failure) {
            throw new IllegalStateException("Pruefobjekt-Loeschen fehlgeschlagen", failure);
        }
    }

    static int lockUnit(java.sql.Connection connection, long clientId, long unitId) throws SQLException {
        String sql = "SELECT u.id FROM unit_under_test u JOIN check_schema s ON s.id=u.check_schema_id "
                + "WHERE s.client_id=? AND u.id=? FOR UPDATE OF u";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, unitId);
            try (var row = statement.executeQuery()) {
                return row.next() ? 1 : 0;
            }
        }
    }

    static int deleteCheckElements(java.sql.Connection connection, long clientId, long unitId) throws SQLException {
        String sql = "DELETE FROM check_element e USING unit_under_test u, check_schema s "
                + "WHERE u.id=e.unit_under_test_id AND s.id=u.check_schema_id AND s.client_id=? AND u.id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, unitId);
            return statement.executeUpdate();
        }
    }

    static int deleteUnit(java.sql.Connection connection, long clientId, long unitId) throws SQLException {
        String sql = "DELETE FROM unit_under_test u USING check_schema s "
                + "WHERE u.check_schema_id=s.id AND s.client_id=? AND u.id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, unitId);
            return statement.executeUpdate();
        }
    }
    private static UnitUnderTest map(java.sql.ResultSet row) throws SQLException {
        return new UnitUnderTest(row.getLong("id"), UnitUnderTestName.rehydrate(row.getString("name"), row.getString("name_key")),
                row.getLong("category_id"), row.getString("category_name"), row.getLong("version"));
    }
    private static RuntimeException persistenceFailure(SQLException failure) { return new IllegalStateException("Pruefobjekt-Persistenz fehlgeschlagen", failure); }
}
