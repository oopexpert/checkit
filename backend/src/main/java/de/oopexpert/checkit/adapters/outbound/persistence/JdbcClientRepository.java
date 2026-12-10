package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.Client;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.ClientAlreadyExistsException;
import de.oopexpert.checkit.domain.ClientContentCounts;
import de.oopexpert.checkit.domain.ClientNotEmptyException;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Collection;

@Injectable(profiles = "prod")
public class JdbcClientRepository extends ClientRepositoryPort {
    private final DataSourcePort dataSource;

    public JdbcClientRepository(DataSourcePort dataSource) { this.dataSource = dataSource; }

    @Override
    public Optional<Client> findByNameKey(String nameKey) {
        String sql = "SELECT id, name, name_key, version FROM client WHERE name_key = ?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setString(1, nameKey);
            try (var rows = statement.executeQuery()) {
                return rows.next() ? Optional.of(new Client(rows.getLong("id"),
                        ClientName.rehydrate(rows.getString("name"), rows.getString("name_key")), rows.getLong("version")))
                        : Optional.empty();
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Optional<Client> findById(long clientId) {
        String sql = "SELECT id, name, name_key, version FROM client WHERE id = ?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var rows = statement.executeQuery()) {
                return rows.next() ? Optional.of(map(rows)) : Optional.empty();
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public List<Client> findByIds(Collection<Long> clientIds) {
        if (clientIds.isEmpty()) return List.of();
        String sql = "SELECT id, name, name_key, version FROM client WHERE id = ANY(?)";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            var ids = connection.createArrayOf("bigint", clientIds.toArray(Long[]::new));
            try {
                statement.setArray(1, ids);
                try (var rows = statement.executeQuery()) {
                    List<Client> result = new ArrayList<>();
                    while (rows.next()) result.add(map(rows));
                    return List.copyOf(result);
                }
            } finally {
                ids.free();
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public List<Client> findAll() {
        List<Client> clients = new ArrayList<>();
        try (var connection = dataSource.dataSource().getConnection();
                var statement = connection.prepareStatement("SELECT id, name, name_key, version FROM client");
                var rows = statement.executeQuery()) {
            while (rows.next()) clients.add(map(rows));
            return List.copyOf(clients);
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Client create(String name, String nameKey, String username) {
        String clientSql = "INSERT INTO client (name, name_key, created_by, updated_by) VALUES (?, ?, ?, ?) RETURNING id";
        try (var connection = dataSource.dataSource().getConnection()) {
            connection.setAutoCommit(false);
            try {
                long id;
                try (var statement = connection.prepareStatement(clientSql)) {
                    statement.setString(1, name);
                    statement.setString(2, nameKey);
                    statement.setString(3, username);
                    statement.setString(4, username);
                    try (var row = statement.executeQuery()) {
                        row.next();
                        id = row.getLong(1);
                    }
                }
                try (var statement = connection.prepareStatement(
                        "INSERT INTO check_schema (client_id, created_by, updated_by) VALUES (?, ?, ?)")) {
                    statement.setLong(1, id);
                    statement.setString(2, username);
                    statement.setString(3, username);
                    statement.executeUpdate();
                }
                connection.commit();
                return new Client(id, ClientName.rehydrate(name, nameKey), 0);
            } catch (SQLException failure) {
                connection.rollback();
                if ("23505".equals(failure.getSQLState())) throw new ClientAlreadyExistsException();
                throw persistenceFailure(failure);
            }
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new ClientAlreadyExistsException();
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Client rename(long clientId, String name, String nameKey, String username, long expectedVersion) {
        String sql = "UPDATE client SET name = ?, name_key = ?, updated_by = ?, updated_at = now(), version = version + 1 "
                + "WHERE id = ? AND version = ? RETURNING id, name, name_key, version";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setString(1, name);
            statement.setString(2, nameKey);
            statement.setString(3, username);
            statement.setLong(4, clientId);
            statement.setLong(5, expectedVersion);
            try (var rows = statement.executeQuery()) {
                if (rows.next()) return map(rows);
            }
            try (var existence = connection.prepareStatement("SELECT 1 FROM client WHERE id = ?")) {
                existence.setLong(1, clientId);
                try (var row = existence.executeQuery()) {
                    if (!row.next()) throw new de.oopexpert.checkit.domain.NotFoundException("CLIENT_NOT_FOUND");
                }
            }
            throw new de.oopexpert.checkit.domain.VersionConflictException();
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new ClientAlreadyExistsException();
            throw persistenceFailure(failure);
        }
    }

    @Override
    public void delete(long clientId) {
        try (var connection = dataSource.dataSource().getConnection()) {
            connection.setAutoCommit(false);
            try (var schema = connection.prepareStatement("DELETE FROM check_schema WHERE client_id = ?")) {
                schema.setLong(1, clientId);
                schema.executeUpdate();
                try (var client = connection.prepareStatement("DELETE FROM client WHERE id = ?")) {
                    client.setLong(1, clientId);
                    client.executeUpdate();
                }
                connection.commit();
            } catch (SQLException failure) {
                connection.rollback();
                throw persistenceFailure(failure);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public ClientContentCounts countContent(long clientId) {
        try (var connection = dataSource.dataSource().getConnection()) {
            return countContent(connection, clientId);
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public void deleteWithSchema(long clientId) {
        try {
            Transactions.run(dataSource, connection -> {
                if (lockClientAndSchemas(connection, clientId) == 0) {
                    throw new NotFoundException("CLIENT_NOT_FOUND");
                }
                ClientContentCounts counts = countContent(connection, clientId);
                if (!counts.isEmpty()) throw new ClientNotEmptyException(counts);
                JdbcProfileReleaseRepository.deleteClientQualityElements(connection, clientId);
                JdbcProfileReleaseRepository.deleteClientQualityTypes(connection, clientId);
                JdbcProfileReleaseRepository.deleteClientProfileReleases(connection, clientId);
                JdbcProfileReleaseRepository.deleteClientCheckElements(connection, clientId);
                JdbcProfileReleaseRepository.deleteClientUnits(connection, clientId);
                JdbcProfileReleaseRepository.deleteClientAssignments(connection, clientId);
                JdbcProfileReleaseRepository.deleteClientCategories(connection, clientId);
                JdbcProfileReleaseRepository.deleteClientCheckElementTypes(connection, clientId);
                JdbcProfileReleaseRepository.deleteClientSchemaReleases(connection, clientId);
                deleteSchema(connection, clientId);
                deleteClient(connection, clientId);
                return null;
            });
        } catch (SQLException failure) {
            if (isRestriction(failure)) {
                throw new ClientNotEmptyException(countContentOnNewConnection(clientId));
            }
            throw persistenceFailure(failure);
        }
    }

    static int lockClientAndSchemas(java.sql.Connection connection, long clientId) throws SQLException {
        String sql = "SELECT s.id FROM check_schema s JOIN client c ON c.id=s.client_id "
                + "WHERE c.id=? FOR UPDATE OF c, s";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var rows = statement.executeQuery()) {
                return rows.next() ? 1 : 0;
            }
        }
    }

    static ClientContentCounts countContent(java.sql.Connection connection, long clientId) throws SQLException {
        String sql = "SELECT "
                + "(SELECT count(*) FROM category t JOIN check_schema s ON s.id=t.check_schema_id WHERE s.client_id=?) AS categories, "
                + "(SELECT count(*) FROM check_element_type t JOIN check_schema s ON s.id=t.check_schema_id WHERE s.client_id=?) AS check_element_types, "
                + "(SELECT count(*) FROM unit_under_test t JOIN check_schema s ON s.id=t.check_schema_id WHERE s.client_id=?) AS units_under_test, "
                + "(SELECT count(*) FROM check_profile t JOIN check_schema s ON s.id=t.check_schema_id WHERE s.client_id=?) AS profiles";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, clientId);
            statement.setLong(3, clientId);
            statement.setLong(4, clientId);
            try (var row = statement.executeQuery()) {
                row.next();
                return new ClientContentCounts(row.getInt("categories"), row.getInt("check_element_types"),
                        row.getInt("units_under_test"), row.getInt("profiles"));
            }
        }
    }

    static int deleteSchema(java.sql.Connection connection, long clientId) throws SQLException {
        try (var statement = connection.prepareStatement("DELETE FROM check_schema WHERE client_id=?")) {
            statement.setLong(1, clientId);
            return statement.executeUpdate();
        }
    }

    static int deleteClient(java.sql.Connection connection, long clientId) throws SQLException {
        try (var statement = connection.prepareStatement("DELETE FROM client WHERE id=?")) {
            statement.setLong(1, clientId);
            return statement.executeUpdate();
        }
    }

    private ClientContentCounts countContentOnNewConnection(long clientId) {
        try (var connection = dataSource.dataSource().getConnection()) {
            return countContent(connection, clientId);
        } catch (SQLException countFailure) {
            throw persistenceFailure(countFailure);
        }
    }

    private static boolean isRestriction(SQLException failure) {
        return "23001".equals(failure.getSQLState()) || "23503".equals(failure.getSQLState());
    }

    private static RuntimeException persistenceFailure(SQLException failure) {
        if ("23505".equals(failure.getSQLState())) return new ClientAlreadyExistsException();
        return new IllegalStateException("Client persistence failed", failure);
    }

    private static Client map(java.sql.ResultSet row) throws SQLException {
        return new Client(row.getLong("id"),
                ClientName.rehydrate(row.getString("name"), row.getString("name_key")), row.getLong("version"));
    }
}
