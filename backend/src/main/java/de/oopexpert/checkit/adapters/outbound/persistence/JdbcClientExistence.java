package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.ClientExistencePort;
import de.oopexpert.checkit.ResolverDataSourcePort;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

@Injectable(profiles = "prod")
public class JdbcClientExistence extends ClientExistencePort {
    private final ResolverDataSourcePort resolverDataSource;

    public JdbcClientExistence(ResolverDataSourcePort resolverDataSource) { this.resolverDataSource = resolverDataSource; }

    @Override
    public boolean exists(long clientId) {
        try (var connection = resolverDataSource.dataSource().getConnection();
                var statement = connection.prepareStatement("SELECT 1 FROM client WHERE id = ?")) {
            statement.setLong(1, clientId);
            try (var rows = statement.executeQuery()) { return rows.next(); }
        } catch (SQLException failure) {
            throw new IllegalStateException("Client resolver lookup failed", failure);
        }
    }

    @Override
    public List<Long> allIds() {
        try (var connection = resolverDataSource.dataSource().getConnection();
                var statement = connection.prepareStatement("SELECT id FROM client ORDER BY id");
                var rows = statement.executeQuery()) {
            List<Long> ids = new ArrayList<>();
            while (rows.next()) ids.add(rows.getLong("id"));
            return List.copyOf(ids);
        } catch (SQLException failure) {
            throw new IllegalStateException("Client ID lookup failed", failure);
        }
    }
}
