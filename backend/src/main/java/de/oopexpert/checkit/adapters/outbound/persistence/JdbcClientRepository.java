package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.client.Client;
import de.oopexpert.checkit.domain.client.ClientName;
import de.oopexpert.checkit.domain.client.ClientAlreadyExistsException;
import de.oopexpert.checkit.domain.client.ClientContentCounts;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Collection;

@Injectable(profiles = "prod")
public class JdbcClientRepository extends ClientRepositoryPort {
    @FunctionalInterface
    interface ClientDeletion { int run(java.sql.Connection connection, long clientId) throws SQLException; }

    record CascadeStep(String table, ClientDeletion deletion) { }

    /**
     * Deletion cascade of {@link #deleteWithSchema}: one step per table with a foreign-key path to {@code client},
     * children before parents (checks reference profile releases, so they come first). The guard test
     * {@code ClientRepositoryIT.cascadeCoversEveryTableWithClientPath} compares {@link #cascadeTables()} with the
     * schema: a new migration with client reference needs a step here, otherwise that test is red.
     */
    private static final List<CascadeStep> CASCADE = List.of(
            new CascadeStep("check_unit_exclusion", JdbcClientRepository::deleteClientCheckUnitExclusions),
            new CascadeStep("check_rating", JdbcClientRepository::deleteClientCheckRatings),
            new CascadeStep("check_item", JdbcClientRepository::deleteClientCheckItems),
            new CascadeStep("check_record", JdbcClientRepository::deleteClientChecks),
            new CascadeStep("quality_element", JdbcClientRepository::deleteClientQualityElements),
            new CascadeStep("quality_element_type", JdbcClientRepository::deleteClientQualityElementTypes),
            new CascadeStep("release_quality_element", JdbcClientRepository::deleteClientReleaseQualityElements),
            new CascadeStep("release_quality_element_type", JdbcClientRepository::deleteClientReleaseQualityElementTypes),
            new CascadeStep("release_check_element", JdbcClientRepository::deleteClientReleaseCheckElements),
            new CascadeStep("release_unit_under_test", JdbcClientRepository::deleteClientReleaseUnits),
            new CascadeStep("release_categorized_check_element_type", JdbcClientRepository::deleteClientReleaseAssignments),
            new CascadeStep("release_category", JdbcClientRepository::deleteClientReleaseCategories),
            new CascadeStep("release_check_element_type", JdbcClientRepository::deleteClientReleaseCheckElementTypes),
            new CascadeStep("profile_release", JdbcClientRepository::deleteClientProfileReleaseRows),
            new CascadeStep("schema_release", JdbcClientRepository::deleteClientSchemaReleases),
            new CascadeStep("check_element", JdbcClientRepository::deleteClientCheckElements),
            new CascadeStep("categorized_check_element_type", JdbcClientRepository::deleteClientAssignments),
            new CascadeStep("unit_under_test", JdbcClientRepository::deleteClientUnits),
            new CascadeStep("category", JdbcClientRepository::deleteClientCategories),
            new CascadeStep("check_element_type", JdbcClientRepository::deleteClientCheckElementTypes),
            new CascadeStep("check_profile", JdbcClientRepository::deleteClientProfiles),
            new CascadeStep("check_schema", JdbcClientRepository::deleteSchema),
            new CascadeStep("client", JdbcClientRepository::deleteClient));

    private final DataSourcePort dataSource;

    /** Tables whose rows the client deletion removes (derived from the cascade that is executed). */
    static java.util.Set<String> cascadeTables() {
        return CASCADE.stream().map(CascadeStep::table).collect(java.util.stream.Collectors.toUnmodifiableSet());
    }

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
                    if (!row.next()) throw new de.oopexpert.checkit.domain.shared.NotFoundException(ErrorCodes.CLIENT_NOT_FOUND);
                }
            }
            throw new de.oopexpert.checkit.domain.shared.VersionConflictException();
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
                    throw new NotFoundException(ErrorCodes.CLIENT_NOT_FOUND);
                }
                for (CascadeStep step : CASCADE) step.deletion().run(connection, clientId);
                return null;
            });
        } catch (SQLException failure) {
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
                + "(SELECT count(*) FROM check_profile t JOIN check_schema s ON s.id=t.check_schema_id WHERE s.client_id=?) AS profiles, "
                + "(SELECT count(DISTINCT p.id) FROM check_profile p JOIN check_schema s ON s.id=p.check_schema_id "
                + "JOIN profile_release r ON r.origin_profile_id=p.id AND r.check_schema_id=s.id "
                + "WHERE s.client_id=?) AS released_profiles, "
                + "(SELECT count(*) FROM check_record WHERE client_id=?) AS checks";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, clientId);
            statement.setLong(3, clientId);
            statement.setLong(4, clientId);
            statement.setLong(5, clientId);
            statement.setLong(6, clientId);
            try (var row = statement.executeQuery()) {
                row.next();
                return new ClientContentCounts(row.getInt("categories"), row.getInt("check_element_types"),
                        row.getInt("units_under_test"), row.getInt("profiles"), row.getInt("released_profiles"),
                        row.getInt("checks"));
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

    static int deleteClientChecks(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM check_record WHERE client_id=?", clientId);
    }

    static int deleteClientQualityElements(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM quality_element q USING check_profile p, check_schema s "
                + "WHERE q.check_profile_id=p.id AND p.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientCheckRatings(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM check_rating r USING check_record cr "
                + "WHERE r.check_id=cr.id AND cr.client_id=?", clientId);
    }

    static int deleteClientCheckUnitExclusions(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM check_unit_exclusion e USING check_record cr "
                + "WHERE e.check_id=cr.id AND cr.client_id=?", clientId);
    }

    static int deleteClientCheckItems(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM check_item i USING check_record cr "
                + "WHERE i.check_id=cr.id AND cr.client_id=?", clientId);
    }

    static int deleteClientQualityElementTypes(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM quality_element_type q USING check_profile p, check_schema s "
                + "WHERE q.check_profile_id=p.id AND p.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientReleaseQualityElements(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM release_quality_element q USING profile_release r, schema_release sr, check_schema s "
                + "WHERE q.profile_release_id=r.id AND r.schema_release_id=sr.id AND sr.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientReleaseQualityElementTypes(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM release_quality_element_type q USING profile_release r, schema_release sr, check_schema s "
                + "WHERE q.profile_release_id=r.id AND r.schema_release_id=sr.id AND sr.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientProfileReleaseRows(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM profile_release r USING check_schema s "
                + "WHERE r.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientReleaseCheckElements(java.sql.Connection connection, long clientId) throws SQLException {
        return deleteClientSchemaCopy(connection, "release_check_element", clientId);
    }

    static int deleteClientReleaseUnits(java.sql.Connection connection, long clientId) throws SQLException {
        return deleteClientSchemaCopy(connection, "release_unit_under_test", clientId);
    }

    static int deleteClientReleaseAssignments(java.sql.Connection connection, long clientId) throws SQLException {
        return deleteClientSchemaCopy(connection, "release_categorized_check_element_type", clientId);
    }

    static int deleteClientReleaseCategories(java.sql.Connection connection, long clientId) throws SQLException {
        return deleteClientSchemaCopy(connection, "release_category", clientId);
    }

    static int deleteClientReleaseCheckElementTypes(java.sql.Connection connection, long clientId) throws SQLException {
        return deleteClientSchemaCopy(connection, "release_check_element_type", clientId);
    }

    static int deleteClientSchemaReleases(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM schema_release r USING check_schema s "
                + "WHERE r.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientCheckElements(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM check_element e USING unit_under_test u, check_schema s "
                + "WHERE e.unit_under_test_id=u.id AND u.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientAssignments(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM categorized_check_element_type a USING check_schema s "
                + "WHERE a.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientUnits(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM unit_under_test u USING check_schema s "
                + "WHERE u.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientCategories(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM category c USING check_schema s "
                + "WHERE c.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientCheckElementTypes(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM check_element_type t USING check_schema s "
                + "WHERE t.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientProfiles(java.sql.Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM check_profile p USING check_schema s "
                + "WHERE p.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    private static int deleteClientSchemaCopy(java.sql.Connection connection, String table, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM " + table + " r USING schema_release sr, check_schema s "
                + "WHERE r.schema_release_id=sr.id AND sr.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    private static int executeClientDelete(java.sql.Connection connection, String sql, long clientId) throws SQLException {
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            return statement.executeUpdate();
        }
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
