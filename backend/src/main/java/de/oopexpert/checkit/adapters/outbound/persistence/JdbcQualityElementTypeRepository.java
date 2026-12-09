package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.QualityElementTypeRepositoryPort;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.QualityElementType;
import de.oopexpert.checkit.domain.QualityElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.QualityElementTypeName;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "prod")
public class JdbcQualityElementTypeRepository extends QualityElementTypeRepositoryPort {
    private final DataSourcePort dataSource;

    public JdbcQualityElementTypeRepository(DataSourcePort dataSource) { this.dataSource = dataSource; }

    @Override
    public List<QualityElementType> findAllByProfile(long clientId, long profileId) {
        String sql = "SELECT q.id, q.check_profile_id, q.name, q.name_key, q.version FROM quality_element_type q "
                + "JOIN check_schema s ON s.id = q.check_schema_id WHERE s.client_id = ? AND q.check_profile_id = ?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var rows = statement.executeQuery()) {
                List<QualityElementType> result = new ArrayList<>();
                while (rows.next()) result.add(map(rows));
                return List.copyOf(result);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Optional<QualityElementType> findByNameKey(long clientId, long profileId, String nameKey) {
        String sql = "SELECT q.id, q.check_profile_id, q.name, q.name_key, q.version FROM quality_element_type q "
                + "JOIN check_schema s ON s.id = q.check_schema_id WHERE s.client_id = ? AND q.check_profile_id = ? AND q.name_key = ?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            statement.setString(3, nameKey);
            try (var row = statement.executeQuery()) {
                return row.next() ? Optional.of(map(row)) : Optional.empty();
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public QualityElementType create(long clientId, long profileId, QualityElementTypeName name, String actor) {
        String sql = "INSERT INTO quality_element_type (check_schema_id, check_profile_id, name, name_key, created_by, updated_by) "
                + "SELECT p.check_schema_id, p.id, ?, ?, ?, ? FROM check_profile p "
                + "JOIN check_schema s ON s.id = p.check_schema_id WHERE s.client_id = ? AND p.id = ? "
                + "RETURNING id, check_profile_id, name, name_key, version";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setString(1, name.value());
            statement.setString(2, name.key());
            statement.setString(3, actor);
            statement.setString(4, actor);
            statement.setLong(5, clientId);
            statement.setLong(6, profileId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new NotFoundException("PROFILE_NOT_FOUND");
                return map(row);
            }
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new QualityElementTypeAlreadyExistsException();
            throw persistenceFailure(failure);
        }
    }

    private static QualityElementType map(java.sql.ResultSet row) throws SQLException {
        return new QualityElementType(row.getLong("id"), row.getLong("check_profile_id"),
                QualityElementTypeName.rehydrate(row.getString("name"), row.getString("name_key")), row.getLong("version"));
    }

    private static RuntimeException persistenceFailure(SQLException failure) {
        return new IllegalStateException("Quality element type persistence failed", failure);
    }
}
