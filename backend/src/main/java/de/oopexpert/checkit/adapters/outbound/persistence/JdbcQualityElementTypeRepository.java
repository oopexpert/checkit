package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.QualityElementTypeRepositoryPort;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.profile.QualityElementType;
import de.oopexpert.checkit.domain.profile.QualityElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.profile.QualityElementTypeName;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.postgresql.util.PSQLException;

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
                if (!row.next()) throw new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND);
                return map(row);
            }
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new QualityElementTypeAlreadyExistsException();
            if ("23503".equals(failure.getSQLState()) && hasConstraint(failure, "fk_quality_element_type_profile_schema")) {
                throw new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND);
            }
            throw persistenceFailure(failure);
        }
    }

    @Override
    public QualityElementType rename(long clientId, long profileId, long typeId, QualityElementTypeName name,
            String actor, long expectedVersion) {
        String sql = "UPDATE quality_element_type q SET name = ?, name_key = ?, updated_by = ?, updated_at = now(), "
                + "version = q.version + 1 FROM check_schema s WHERE s.id = q.check_schema_id AND s.client_id = ? "
                + "AND q.check_profile_id = ? AND q.id = ? AND q.version = ? "
                + "RETURNING q.id, q.check_profile_id, q.name, q.name_key, q.version";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setString(1, name.value());
            statement.setString(2, name.key());
            statement.setString(3, actor);
            statement.setLong(4, clientId);
            statement.setLong(5, profileId);
            statement.setLong(6, typeId);
            statement.setLong(7, expectedVersion);
            try (var row = statement.executeQuery()) {
                if (row.next()) return map(row);
            }
            if (!existsForClient(connection, clientId, typeId)) throw new NotFoundException(ErrorCodes.QUALITY_ELEMENT_TYPE_NOT_FOUND);
            if (!existsInProfile(connection, profileId, typeId)) throw new NotFoundException(ErrorCodes.QUALITY_ELEMENT_TYPE_NOT_FOUND);
            throw new VersionConflictException();
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new QualityElementTypeAlreadyExistsException();
            throw persistenceFailure(failure);
        }
    }

    @Override
    public void delete(long clientId, long profileId, long typeId) {
        String sql = "DELETE FROM quality_element_type q USING check_schema s "
                + "WHERE q.check_schema_id=s.id AND s.client_id=? AND q.check_profile_id=? AND q.id=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            statement.setLong(3, typeId);
            if (statement.executeUpdate() == 0) throw new NotFoundException(ErrorCodes.QUALITY_ELEMENT_TYPE_NOT_FOUND);
        } catch (SQLException failure) {
            throw Transactions.removalFailure(failure);
        }
    }

    @Override
    public List<String> findQualityElementLabelsUsing(long clientId, long profileId, long typeId) {
        String sql = "SELECT c.name AS category, t.name AS check_element_type FROM quality_element q "
                + "JOIN check_schema s ON s.id=q.check_schema_id "
                + "JOIN check_profile p ON p.id=q.check_profile_id AND p.check_schema_id=s.id "
                + "JOIN categorized_check_element_type a ON a.id=q.categorized_check_element_type_id AND a.check_schema_id=s.id "
                + "JOIN category c ON c.id=a.category_id AND c.check_schema_id=s.id "
                + "JOIN check_element_type t ON t.id=a.check_element_type_id AND t.check_schema_id=s.id "
                + "WHERE s.client_id=? AND p.id=? AND q.quality_element_type_id=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            statement.setLong(3, typeId);
            try (var rows = statement.executeQuery()) {
                List<String> names = new ArrayList<>();
                while (rows.next()) names.add(rows.getString("category") + " / " + rows.getString("check_element_type"));
                return List.copyOf(names);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    private static boolean existsInProfile(java.sql.Connection connection, long profileId, long typeId) throws SQLException {
        try (var statement = connection.prepareStatement("SELECT 1 FROM quality_element_type q WHERE q.check_profile_id = ? AND q.id = ?")) {
            statement.setLong(1, profileId);
            statement.setLong(2, typeId);
            try (var row = statement.executeQuery()) { return row.next(); }
        }
    }

    private static boolean existsForClient(java.sql.Connection connection, long clientId, long typeId) throws SQLException {
        try (var statement = connection.prepareStatement("SELECT 1 FROM quality_element_type q "
                + "JOIN check_schema s ON s.id = q.check_schema_id WHERE s.client_id = ? AND q.id = ?")) {
            statement.setLong(1, clientId);
            statement.setLong(2, typeId);
            try (var row = statement.executeQuery()) { return row.next(); }
        }
    }

    private static QualityElementType map(java.sql.ResultSet row) throws SQLException {
        return new QualityElementType(row.getLong("id"), row.getLong("check_profile_id"),
                QualityElementTypeName.rehydrate(row.getString("name"), row.getString("name_key")), row.getLong("version"));
    }

    private static RuntimeException persistenceFailure(SQLException failure) {
        return new IllegalStateException("Quality element type persistence failed", failure);
    }

    private static boolean hasConstraint(SQLException failure, String expected) {
        return failure instanceof PSQLException postgres && postgres.getServerErrorMessage() != null
                && expected.equals(postgres.getServerErrorMessage().getConstraint());
    }
}
