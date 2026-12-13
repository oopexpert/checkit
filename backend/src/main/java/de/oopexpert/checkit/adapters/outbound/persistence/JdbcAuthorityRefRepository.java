package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.AuthorityRefPort;
import de.oopexpert.checkit.domain.client.AuthorityReference;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.Map;

@Injectable(profiles = "prod")
public class JdbcAuthorityRefRepository extends AuthorityRefPort {
    private final DataSourcePort dataSource;

    public JdbcAuthorityRefRepository(DataSourcePort dataSource) { this.dataSource = dataSource; }

    @Override
    public Map<String, AuthorityReference> findAll() {
        String sql = "SELECT symbolic_name, authority_type, authority_id FROM authority_ref ORDER BY symbolic_name";
        try (var connection = dataSource.dataSource().getConnection();
                var statement = connection.prepareStatement(sql);
                var rows = statement.executeQuery()) {
            Map<String, AuthorityReference> references = new LinkedHashMap<>();
            while (rows.next()) {
                references.put(rows.getString(1), new AuthorityReference(rows.getString(2), rows.getLong(3)));
            }
            return Map.copyOf(references);
        } catch (SQLException failure) {
            throw new IllegalStateException("authority_ref read failed", failure);
        }
    }

    @Override
    public void complete(Map<String, AuthorityReference> references) {
        String sql = "INSERT INTO authority_ref (symbolic_name, authority_type, authority_id) VALUES (?, ?, ?) "
                + "ON CONFLICT (symbolic_name) DO UPDATE SET authority_type = EXCLUDED.authority_type, "
                + "authority_id = EXCLUDED.authority_id, updated_at = now()";
        try (var connection = dataSource.dataSource().getConnection()) {
            connection.setAutoCommit(false);
            try (var delete = connection.prepareStatement("DELETE FROM authority_ref")) {
                delete.executeUpdate();
            }
            try (var statement = connection.prepareStatement(sql)) {
            for (var entry : references.entrySet()) {
                statement.setString(1, entry.getKey());
                statement.setString(2, entry.getValue().type());
                statement.setLong(3, entry.getValue().id());
                statement.addBatch();
            }
            statement.executeBatch();
            }
            connection.commit();
        } catch (SQLException failure) {
            throw new IllegalStateException("authority_ref write failed", failure);
        }
    }
}
