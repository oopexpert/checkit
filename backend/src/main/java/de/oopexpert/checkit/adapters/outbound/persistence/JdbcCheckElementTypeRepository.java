package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.CheckElementTypeRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.schema.CheckElementType;
import de.oopexpert.checkit.domain.schema.CheckElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "prod")
public class JdbcCheckElementTypeRepository extends CheckElementTypeRepositoryPort {
    private final DataSourcePort dataSource;
    public JdbcCheckElementTypeRepository(DataSourcePort dataSource) { this.dataSource = dataSource; }

    @Override public CheckElementType create(long clientId, CheckElementTypeName name, String unit, String actor) {
        String sql = "INSERT INTO check_element_type (check_schema_id, name, name_key, unit, created_by, updated_by) "
                + "SELECT id, ?, ?, ?, ?, ? FROM check_schema WHERE client_id = ? RETURNING id, name, name_key, unit, version";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setString(1, name.value()); statement.setString(2, name.key()); statement.setString(3, unit);
            statement.setString(4, actor); statement.setString(5, actor); statement.setLong(6, clientId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new de.oopexpert.checkit.domain.shared.NotFoundException(ErrorCodes.CLIENT_NOT_FOUND);
                return map(row);
            }
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new CheckElementTypeAlreadyExistsException();
            throw persistenceFailure(failure);
        }
    }

    @Override public List<CheckElementType> findAllByClient(long clientId) {
        String sql = "SELECT c.id, c.name, c.name_key, c.unit, c.version FROM check_element_type c "
                + "JOIN check_schema s ON s.id = c.check_schema_id WHERE s.client_id = ?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var rows = statement.executeQuery()) {
                List<CheckElementType> result = new ArrayList<>(); while (rows.next()) result.add(map(rows)); return List.copyOf(result);
            }
        } catch (SQLException failure) { throw persistenceFailure(failure); }
    }

    @Override public Optional<CheckElementType> findByNameKey(long clientId, String nameKey) {
        String sql = "SELECT c.id, c.name, c.name_key, c.unit, c.version FROM check_element_type c "
                + "JOIN check_schema s ON s.id = c.check_schema_id WHERE s.client_id = ? AND c.name_key = ?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId); statement.setString(2, nameKey);
            try (var row = statement.executeQuery()) { return row.next() ? Optional.of(map(row)) : Optional.empty(); }
        } catch (SQLException failure) { throw persistenceFailure(failure); }
    }

    @Override public Optional<CheckElementType> findById(long clientId, long typeId) {
        String sql = "SELECT c.id, c.name, c.name_key, c.unit, c.version FROM check_element_type c "
                + "JOIN check_schema s ON s.id = c.check_schema_id WHERE s.client_id = ? AND c.id = ?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId); statement.setLong(2, typeId);
            try (var row = statement.executeQuery()) { return row.next() ? Optional.of(map(row)) : Optional.empty(); }
        } catch (SQLException failure) { throw persistenceFailure(failure); }
    }

    @Override public CheckElementType update(long clientId, long typeId, CheckElementTypeName name, String unit, String actor, long version) {
        String sql = "UPDATE check_element_type c SET name = ?, name_key = ?, unit = ?, updated_by = ?, updated_at = now(), version = c.version + 1 "
                + "FROM check_schema s WHERE c.check_schema_id = s.id AND s.client_id = ? AND c.id = ? AND c.version = ? "
                + "RETURNING c.id, c.name, c.name_key, c.unit, c.version";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setString(1, name.value()); statement.setString(2, name.key()); statement.setString(3, unit);
            statement.setString(4, actor); statement.setLong(5, clientId); statement.setLong(6, typeId); statement.setLong(7, version);
            try (var row = statement.executeQuery()) { if (row.next()) return map(row); }
            if (findById(clientId, typeId).isEmpty()) throw new NotFoundException(ErrorCodes.CHECK_ELEMENT_TYPE_NOT_FOUND);
            throw new VersionConflictException();
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new CheckElementTypeAlreadyExistsException();
            throw persistenceFailure(failure);
        }
    }

    @Override public void delete(long clientId, long typeId) {
        String sql = "DELETE FROM check_element_type t USING check_schema s "
                + "WHERE t.check_schema_id=s.id AND s.client_id=? AND t.id=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, typeId);
            if (statement.executeUpdate() == 0) throw new NotFoundException(ErrorCodes.CHECK_ELEMENT_TYPE_NOT_FOUND);
        } catch (SQLException failure) {
            throw Transactions.removalFailure(failure);
        }
    }

    @Override public List<String> findCategoryNamesUsing(long clientId, long typeId) {
        String sql = "SELECT c.name FROM categorized_check_element_type a "
                + "JOIN category c ON c.id=a.category_id AND c.check_schema_id=a.check_schema_id "
                + "JOIN check_schema s ON s.id=a.check_schema_id "
                + "WHERE s.client_id=? AND a.check_element_type_id=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, typeId);
            try (var rows = statement.executeQuery()) {
                List<String> names = new ArrayList<>();
                while (rows.next()) names.add(rows.getString("name"));
                return List.copyOf(names);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    private static CheckElementType map(java.sql.ResultSet row) throws SQLException {
        return new CheckElementType(row.getLong("id"), CheckElementTypeName.rehydrate(row.getString("name"), row.getString("name_key")),
                row.getString("unit"), row.getLong("version"));
    }
    private static RuntimeException persistenceFailure(SQLException failure) { return new IllegalStateException("Check element type persistence failed", failure); }
}
