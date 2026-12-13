package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.RecentChangesPort;
import de.oopexpert.checkit.domain.client.RecentChange;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

@Injectable(profiles = "prod")
public class JdbcRecentChangesRepository extends RecentChangesPort {
    private static final String SQL = "WITH manager_clients AS (SELECT ?::bigint[] AS ids), recent AS ("
            + "SELECT 'CATEGORY' AS kind, c.id AS object_id, s.client_id, c.name, cl.name AS client_name, "
            + "c.updated_at, c.created_at, c.updated_by FROM category c "
            + "JOIN check_schema s ON s.id=c.check_schema_id JOIN client cl ON cl.id=s.client_id "
            + "CROSS JOIN manager_clients m WHERE s.client_id = ANY (m.ids) "
            + "UNION ALL "
            + "SELECT 'CHECK_ELEMENT_TYPE', t.id, s.client_id, t.name, cl.name, t.updated_at, t.created_at, t.updated_by "
            + "FROM check_element_type t JOIN check_schema s ON s.id=t.check_schema_id "
            + "JOIN client cl ON cl.id=s.client_id CROSS JOIN manager_clients m WHERE s.client_id = ANY (m.ids) "
            + "UNION ALL "
            + "SELECT 'UNIT_UNDER_TEST', u.id, s.client_id, u.name, cl.name, u.updated_at, u.created_at, u.updated_by "
            + "FROM unit_under_test u JOIN check_schema s ON s.id=u.check_schema_id "
            + "JOIN client cl ON cl.id=s.client_id CROSS JOIN manager_clients m WHERE s.client_id = ANY (m.ids)"
            + ") SELECT kind, object_id, client_id, name, client_name, updated_at, created_at, updated_by FROM recent "
            + "ORDER BY updated_at DESC, created_at DESC, kind ASC, object_id ASC LIMIT 5";

    private final DataSourcePort dataSource;

    public JdbcRecentChangesRepository(DataSourcePort dataSource) { this.dataSource = dataSource; }

    @Override
    public List<RecentChange> findLatest(Collection<Long> clientIds) {
        if (clientIds.isEmpty()) return List.of();
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(SQL)) {
            var ids = connection.createArrayOf("bigint", clientIds.toArray(Long[]::new));
            try {
                statement.setArray(1, ids);
                try (var rows = statement.executeQuery()) {
                    List<RecentChange> result = new ArrayList<>();
                    while (rows.next()) {
                        result.add(new RecentChange(rows.getString("kind"), rows.getLong("object_id"),
                                rows.getLong("client_id"), rows.getString("name"), rows.getString("client_name"),
                                rows.getTimestamp("updated_at").toInstant(), rows.getTimestamp("created_at").toInstant(),
                                rows.getString("updated_by")));
                    }
                    return List.copyOf(result);
                }
            } finally {
                ids.free();
            }
        } catch (SQLException failure) {
            throw new IllegalStateException("Recent changes persistence failed", failure);
        }
    }
}
