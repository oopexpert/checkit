package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.AssignmentLogPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.assignment.AssignmentLogEntry;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;

@Injectable(profiles = "prod")
public class JdbcAssignmentLogRepository extends AssignmentLogPort {
    private static final String INSERT = """
            INSERT INTO assignment_log
                (occurred_at, actor_username, client_id, client_name, target_username, role, action, outcome, reason)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """;

    private final DataSourcePort dataSource;

    public JdbcAssignmentLogRepository(DataSourcePort dataSource) {
        this.dataSource = dataSource;
    }

    @Override
    public void insert(AssignmentLogEntry entry) {
        try (var connection = dataSource.dataSource().getConnection();
                var statement = connection.prepareStatement(INSERT)) {
            statement.setTimestamp(1, java.sql.Timestamp.from(entry.occurredAt()));
            statement.setString(2, entry.actorUsername());
            if (entry.clientId() == null) statement.setNull(3, java.sql.Types.BIGINT);
            else statement.setLong(3, entry.clientId());
            statement.setString(4, entry.clientName());
            statement.setString(5, entry.targetUsername());
            statement.setString(6, entry.role().name());
            statement.setString(7, entry.action().name());
            statement.setString(8, entry.outcome().name());
            statement.setString(9, entry.reason());
            statement.executeUpdate();
        } catch (SQLException failure) {
            throw new IllegalStateException("Assignment log persistence failed", failure);
        }
    }
}
