package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.CheckProfile;
import de.oopexpert.checkit.domain.CheckProfileAlreadyExistsException;
import de.oopexpert.checkit.domain.CheckProfileName;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "prod")
public class JdbcCheckProfileRepository extends CheckProfileRepositoryPort {
    private final DataSourcePort dataSource;

    public JdbcCheckProfileRepository(DataSourcePort dataSource) { this.dataSource = dataSource; }

    @Override
    public List<CheckProfile> findAllByClient(long clientId) {
        String sql = "SELECT p.id, p.name, p.name_key, p.version FROM check_profile p "
                + "JOIN check_schema s ON s.id = p.check_schema_id WHERE s.client_id = ?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var rows = statement.executeQuery()) {
                List<CheckProfile> result = new ArrayList<>();
                while (rows.next()) result.add(map(rows));
                return List.copyOf(result);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Optional<CheckProfile> findByNameKey(long clientId, String nameKey) {
        String sql = "SELECT p.id, p.name, p.name_key, p.version FROM check_profile p "
                + "JOIN check_schema s ON s.id = p.check_schema_id WHERE s.client_id = ? AND p.name_key = ?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setString(2, nameKey);
            try (var row = statement.executeQuery()) {
                return row.next() ? Optional.of(map(row)) : Optional.empty();
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public CheckProfile create(long clientId, CheckProfileName name, String actor) {
        String sql = "INSERT INTO check_profile (check_schema_id, name, name_key, created_by, updated_by) "
                + "SELECT id, ?, ?, ?, ? FROM check_schema WHERE client_id = ? "
                + "RETURNING id, name, name_key, version";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setString(1, name.value());
            statement.setString(2, name.key());
            statement.setString(3, actor);
            statement.setString(4, actor);
            statement.setLong(5, clientId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new NotFoundException("CLIENT_NOT_FOUND");
                return map(row);
            }
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new CheckProfileAlreadyExistsException();
            throw persistenceFailure(failure);
        }
    }

    @Override
    public CheckProfile rename(long clientId, long profileId, CheckProfileName name, String actor, long expectedVersion) {
        String sql = "UPDATE check_profile p SET name = ?, name_key = ?, updated_by = ?, updated_at = now(), "
                + "version = p.version + 1 FROM check_schema s WHERE p.check_schema_id = s.id "
                + "AND s.client_id = ? AND p.id = ? AND p.version = ? RETURNING p.id, p.name, p.name_key, p.version";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setString(1, name.value());
            statement.setString(2, name.key());
            statement.setString(3, actor);
            statement.setLong(4, clientId);
            statement.setLong(5, profileId);
            statement.setLong(6, expectedVersion);
            try (var row = statement.executeQuery()) {
                if (row.next()) return map(row);
            }
            try (var exists = connection.prepareStatement("SELECT 1 FROM check_profile p "
                    + "JOIN check_schema s ON s.id = p.check_schema_id WHERE s.client_id = ? AND p.id = ?")) {
                exists.setLong(1, clientId);
                exists.setLong(2, profileId);
                try (var row = exists.executeQuery()) {
                    if (!row.next()) throw new NotFoundException("PROFILE_NOT_FOUND");
                }
            }
            throw new VersionConflictException();
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new CheckProfileAlreadyExistsException();
            throw persistenceFailure(failure);
        }
    }

    @Override
    public void deleteWithQualityData(long clientId, long profileId) {
        try {
            Transactions.run(dataSource, connection -> {
                lockProfile(connection, clientId, profileId);
                JdbcProfileReleaseRepository.deleteQualityElements(connection, clientId, profileId);
                JdbcProfileReleaseRepository.deleteQualityElementTypes(connection, clientId, profileId);
                JdbcProfileReleaseRepository.deleteProfileReleases(connection, clientId, profileId);
                JdbcProfileReleaseRepository.deleteUnusedCheckElements(connection, clientId);
                JdbcProfileReleaseRepository.deleteUnusedUnits(connection, clientId);
                JdbcProfileReleaseRepository.deleteUnusedAssignments(connection, clientId);
                JdbcProfileReleaseRepository.deleteUnusedCategories(connection, clientId);
                JdbcProfileReleaseRepository.deleteUnusedCheckElementTypes(connection, clientId);
                JdbcProfileReleaseRepository.deleteUnusedSchemaReleases(connection, clientId);
                deleteQualityElements(connection, clientId, profileId);
                deleteQualityElementTypes(connection, clientId, profileId);
                deleteProfile(connection, clientId, profileId);
                return null;
            });
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    static void lockProfile(java.sql.Connection connection, long clientId, long profileId) throws SQLException {
        String sql = "SELECT p.id FROM check_profile p JOIN check_schema s ON s.id=p.check_schema_id "
                + "WHERE s.client_id=? AND p.id=? FOR UPDATE OF p";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new NotFoundException("PROFILE_NOT_FOUND");
            }
        }
    }

    static int deleteQualityElements(java.sql.Connection connection, long clientId, long profileId) throws SQLException {
        return deleteChildren(connection, "DELETE FROM quality_element q USING check_schema s "
                + "WHERE q.check_schema_id=s.id AND s.client_id=? AND q.check_profile_id=?", clientId, profileId);
    }

    static int deleteQualityElementTypes(java.sql.Connection connection, long clientId, long profileId) throws SQLException {
        return deleteChildren(connection, "DELETE FROM quality_element_type q USING check_schema s "
                + "WHERE q.check_schema_id=s.id AND s.client_id=? AND q.check_profile_id=?", clientId, profileId);
    }

    static void deleteProfile(java.sql.Connection connection, long clientId, long profileId) throws SQLException {
        int deleted = deleteChildren(connection, "DELETE FROM check_profile p USING check_schema s "
                + "WHERE p.check_schema_id=s.id AND s.client_id=? AND p.id=?", clientId, profileId);
        if (deleted == 0) throw new NotFoundException("PROFILE_NOT_FOUND");
    }

    private static int deleteChildren(java.sql.Connection connection, String sql, long clientId, long profileId)
            throws SQLException {
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            return statement.executeUpdate();
        }
    }

    private static CheckProfile map(java.sql.ResultSet row) throws SQLException {
        return new CheckProfile(row.getLong("id"),
                CheckProfileName.rehydrate(row.getString("name"), row.getString("name_key")), row.getLong("version"));
    }

    private static RuntimeException persistenceFailure(SQLException failure) {
        return new IllegalStateException("Check profile persistence failed", failure);
    }
}
