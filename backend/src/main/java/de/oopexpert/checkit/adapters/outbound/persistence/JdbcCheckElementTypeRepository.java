package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.CheckElementTypeRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.CheckElementType;
import de.oopexpert.checkit.domain.CheckElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.CheckElementTypeName;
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
                if (!row.next()) throw new de.oopexpert.checkit.domain.NotFoundException("CLIENT_NOT_FOUND");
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

    private static CheckElementType map(java.sql.ResultSet row) throws SQLException {
        return new CheckElementType(row.getLong("id"), CheckElementTypeName.rehydrate(row.getString("name"), row.getString("name_key")),
                row.getString("unit"), row.getLong("version"));
    }
    private static RuntimeException persistenceFailure(SQLException failure) { return new IllegalStateException("Check element type persistence failed", failure); }
}
