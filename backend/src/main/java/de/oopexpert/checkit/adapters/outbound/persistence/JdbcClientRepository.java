package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.Client;
import de.oopexpert.checkit.domain.ClientName;
import de.oopexpert.checkit.domain.ClientAlreadyExistsException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "prod")
public class JdbcClientRepository extends ClientRepositoryPort {
    private final DataSourcePort dataSource;

    public JdbcClientRepository(DataSourcePort dataSource) { this.dataSource = dataSource; }

    @Override
    public Optional<Client> findByNameKey(String nameKey) {
        String sql = "SELECT id, name, name_key FROM client WHERE name_key = ?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setString(1, nameKey);
            try (var rows = statement.executeQuery()) {
                return rows.next() ? Optional.of(new Client(rows.getLong("id"),
                        ClientName.rehydrate(rows.getString("name"), rows.getString("name_key"))))
                        : Optional.empty();
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public List<Client> findAll() {
        List<Client> clients = new ArrayList<>();
        try (var connection = dataSource.dataSource().getConnection();
                var statement = connection.prepareStatement("SELECT id, name, name_key FROM client");
                var rows = statement.executeQuery()) {
            while (rows.next()) clients.add(new Client(rows.getLong("id"),
                    ClientName.rehydrate(rows.getString("name"), rows.getString("name_key"))));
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
                return new Client(id, ClientName.rehydrate(name, nameKey));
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

    private static RuntimeException persistenceFailure(SQLException failure) {
        if ("23505".equals(failure.getSQLState())) return new ClientAlreadyExistsException();
        return new IllegalStateException("Client persistence failed", failure);
    }
}
