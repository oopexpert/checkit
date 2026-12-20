package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.CheckRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.check.Check;
import de.oopexpert.checkit.domain.check.CheckCompletedException;
import de.oopexpert.checkit.domain.check.CheckNotCompletedException;
import de.oopexpert.checkit.domain.check.CheckIdInUseException;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.check.CheckState;
import de.oopexpert.checkit.domain.check.CheckPutResult;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.release.ProfileNotReleasedException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Injectable(profiles = "prod")
public class JdbcCheckRepository extends CheckRepositoryPort {
    private static final String OWNER_FILTER = " AND (caller.owner IS NULL OR cr.created_by = caller.owner)";
    private final DataSourcePort dataSource;

    public JdbcCheckRepository(DataSourcePort dataSource) { this.dataSource = dataSource; }

    @Override
    public CheckPutResult putWithStatus(CheckScope scope, UUID checkId, long profileId, String createdBy) {
        try {
            return Transactions.run(dataSource, connection -> create(connection, scope, checkId, profileId, createdBy));
        } catch (SQLException failure) {
            if ("23503".equals(failure.getSQLState())) throw new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND);
            throw persistenceFailure(failure);
        }
    }

    @Override
    public List<Check> list(CheckScope scope) {
        String sql = "WITH caller(client_id,owner) AS (SELECT ?::bigint,?::varchar) "
                + "SELECT cr.public_id,pr.name,pr.release_number,cr.created_at,cr.created_by,cr.state,cr.completed_at "
                + "FROM check_record cr JOIN profile_release pr ON pr.id=cr.profile_release_id CROSS JOIN caller "
                + "WHERE cr.client_id=caller.client_id" + OWNER_FILTER + " ORDER BY cr.created_at DESC,cr.id DESC";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId());
            statement.setString(2, scope.owner());
            try (var rows = statement.executeQuery()) {
                List<Check> checks = new ArrayList<>();
                while (rows.next()) checks.add(map(rows));
                return List.copyOf(checks);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Optional<Check> find(CheckScope scope, UUID checkId) {
        try (var connection = dataSource.dataSource().getConnection()) {
            return find(connection, scope, checkId);
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Check complete(CheckScope scope, UUID checkId) {
        try {
            return Transactions.run(dataSource, connection -> complete(connection, scope, checkId));
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Check reopen(CheckScope scope, UUID checkId) {
        try {
            return Transactions.run(dataSource, connection -> reopen(connection, scope, checkId));
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public void delete(CheckScope scope, UUID checkId, boolean mayDeleteCompleted) {
        try {
            Transactions.run(dataSource, connection -> {
                delete(connection, scope, checkId, mayDeleteCompleted);
                return null;
            });
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    private static void delete(Connection connection, CheckScope scope, UUID checkId, boolean mayDeleteCompleted)
            throws SQLException {
        long id;
        String state;
        String lock = "SELECT id,state FROM check_record WHERE client_id=? AND public_id=? "
                + "AND (?::varchar IS NULL OR created_by=?) FOR UPDATE";
        try (var statement = connection.prepareStatement(lock)) {
            statement.setLong(1, scope.clientId());
            statement.setObject(2, checkId);
            statement.setString(3, scope.owner());
            statement.setString(4, scope.owner());
            try (var rows = statement.executeQuery()) {
                if (!rows.next()) throw new NotFoundException(ErrorCodes.CHECK_NOT_FOUND);
                id = rows.getLong("id");
                state = rows.getString("state");
            }
        }
        if ("COMPLETED".equals(state) && !mayDeleteCompleted) throw new AccessDeniedException();
        deleteCheckUnitExclusions(connection, id, scope.clientId());
        deleteCheckRatings(connection, id, scope.clientId());
        deleteCheckItems(connection, id, scope.clientId());
        deleteCheckRecord(connection, id, scope.clientId());
    }

    static int deleteCheckRatings(Connection connection, long checkId, long clientId) throws SQLException {
        return deleteCheckChild(connection, "DELETE FROM check_rating r USING check_record cr "
                + "WHERE r.check_id=? AND cr.id=r.check_id AND cr.client_id=?", checkId, clientId);
    }

    static int deleteCheckUnitExclusions(Connection connection, long checkId, long clientId) throws SQLException {
        return deleteCheckChild(connection, "DELETE FROM check_unit_exclusion e USING check_record cr "
                + "WHERE e.check_id=? AND cr.id=e.check_id AND cr.client_id=?", checkId, clientId);
    }

    static int deleteCheckItems(Connection connection, long checkId, long clientId) throws SQLException {
        return deleteCheckChild(connection, "DELETE FROM check_item i USING check_record cr "
                + "WHERE i.check_id=? AND cr.id=i.check_id AND cr.client_id=?", checkId, clientId);
    }

    static int deleteCheckRecord(Connection connection, long checkId, long clientId) throws SQLException {
        return deleteCheckChild(connection, "DELETE FROM check_record WHERE id=? AND client_id=?", checkId, clientId);
    }

    private static int deleteCheckChild(Connection connection, String sql, long checkId, long clientId) throws SQLException {
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, checkId);
            statement.setLong(2, clientId);
            return statement.executeUpdate();
        }
    }

    private static Check reopen(Connection connection, CheckScope scope, UUID checkId) throws SQLException {
        String lock = "SELECT id,state FROM check_record WHERE client_id=? AND public_id=? "
                + "AND (?::varchar IS NULL OR created_by=?) FOR UPDATE";
        String state;
        try (var statement = connection.prepareStatement(lock)) {
            statement.setLong(1, scope.clientId());
            statement.setObject(2, checkId);
            statement.setString(3, scope.owner());
            statement.setString(4, scope.owner());
            try (var rows = statement.executeQuery()) {
                if (!rows.next()) throw new NotFoundException(ErrorCodes.CHECK_NOT_FOUND);
                state = rows.getString("state");
            }
        }
        if (!"COMPLETED".equals(state)) throw new CheckNotCompletedException();
        try (var statement = connection.prepareStatement("UPDATE check_record SET state='OPEN',completed_at=NULL "
                + "WHERE client_id=? AND public_id=? AND (?::varchar IS NULL OR created_by=?)")) {
            statement.setLong(1, scope.clientId());
            statement.setObject(2, checkId);
            statement.setString(3, scope.owner());
            statement.setString(4, scope.owner());
            if (statement.executeUpdate() != 1) throw new NotFoundException(ErrorCodes.CHECK_NOT_FOUND);
        }
        return find(connection, scope, checkId).orElseThrow(() -> new NotFoundException(ErrorCodes.CHECK_NOT_FOUND));
    }

    private static Check complete(Connection connection, CheckScope scope, UUID checkId) throws SQLException {
        String lock = "SELECT id,state FROM check_record WHERE client_id=? AND public_id=? "
                + "AND (?::varchar IS NULL OR created_by=?) FOR UPDATE";
        String state;
        try (var statement = connection.prepareStatement(lock)) {
            statement.setLong(1, scope.clientId());
            statement.setObject(2, checkId);
            statement.setString(3, scope.owner());
            statement.setString(4, scope.owner());
            try (var rows = statement.executeQuery()) {
                if (!rows.next()) throw new NotFoundException(ErrorCodes.CHECK_NOT_FOUND);
                state = rows.getString("state");
            }
        }
        if (!"OPEN".equals(state)) throw new CheckCompletedException();
        try (var statement = connection.prepareStatement("UPDATE check_record SET state='COMPLETED',completed_at=now() "
                + "WHERE client_id=? AND public_id=? AND (?::varchar IS NULL OR created_by=?)")) {
            statement.setLong(1, scope.clientId());
            statement.setObject(2, checkId);
            statement.setString(3, scope.owner());
            statement.setString(4, scope.owner());
            if (statement.executeUpdate() != 1) throw new NotFoundException(ErrorCodes.CHECK_NOT_FOUND);
        }
        return find(connection, scope, checkId).orElseThrow(() -> new NotFoundException(ErrorCodes.CHECK_NOT_FOUND));
    }

    private static CheckPutResult create(Connection connection, CheckScope scope, UUID checkId, long profileId, String createdBy) throws SQLException {
        Optional<Check> existing = find(connection, scope, checkId);
        if (existing.isPresent()) {
            if (existing.get().createdBy().equals(createdBy) && profileIdMatches(connection, scope, checkId, profileId, createdBy)) {
                return new CheckPutResult(existing.get(), false);
            }
            throw new CheckIdInUseException();
        }
        ProfileReleaseRow release = currentRelease(connection, scope.clientId(), profileId);
        String insert = "INSERT INTO check_record(client_id,public_id,profile_release_id,schema_release_id,created_by) "
                + "SELECT ?,?,?,pr.schema_release_id,? FROM profile_release pr "
                + "JOIN check_schema s ON s.id=pr.check_schema_id JOIN check_profile p ON p.id=pr.origin_profile_id "
                + "AND p.check_schema_id=s.id WHERE s.client_id=? AND p.id=? AND pr.id=? "
                + "ON CONFLICT (public_id) DO NOTHING";
        try (var statement = connection.prepareStatement(insert)) {
            statement.setLong(1, scope.clientId());
            statement.setObject(2, checkId);
            statement.setLong(3, release.id());
            statement.setString(4, createdBy);
            statement.setLong(5, scope.clientId());
            statement.setLong(6, profileId);
            statement.setLong(7, release.id());
            if (statement.executeUpdate() == 0) {
                Optional<Check> raced = find(connection, scope, checkId);
                if (raced.isPresent() && raced.get().createdBy().equals(createdBy)
                        && profileIdMatches(connection, scope, checkId, profileId, createdBy)) return new CheckPutResult(raced.get(), false);
                throw new CheckIdInUseException();
            }
        }
        Check created = find(connection, scope, checkId).orElseThrow(() -> new IllegalStateException("Inserted check was not visible"));
        return new CheckPutResult(created, true);
    }

    private static ProfileReleaseRow currentRelease(Connection connection, long clientId, long profileId) throws SQLException {
        String sql = "SELECT pr.id FROM profile_release pr JOIN check_schema s ON s.id=pr.check_schema_id "
                + "JOIN check_profile p ON p.id=pr.origin_profile_id AND p.check_schema_id=s.id "
                + "WHERE s.client_id=? AND p.id=? ORDER BY pr.release_number DESC LIMIT 1";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var rows = statement.executeQuery()) {
                if (rows.next()) return new ProfileReleaseRow(rows.getLong(1));
            }
        }
        String profileSql = "SELECT 1 FROM check_profile p JOIN check_schema s ON s.id=p.check_schema_id WHERE s.client_id=? AND p.id=?";
        try (var statement = connection.prepareStatement(profileSql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var rows = statement.executeQuery()) {
                if (rows.next()) throw new ProfileNotReleasedException();
            }
        }
        throw new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND);
    }

    private static boolean profileIdMatches(Connection connection, CheckScope scope, UUID checkId, long profileId, String createdBy) throws SQLException {
        String sql = "SELECT 1 FROM check_record cr JOIN profile_release pr ON pr.id=cr.profile_release_id "
                + "WHERE cr.client_id=? AND cr.public_id=? AND cr.created_by=? AND pr.origin_profile_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId());
            statement.setObject(2, checkId);
            statement.setString(3, createdBy);
            statement.setLong(4, profileId);
            try (var rows = statement.executeQuery()) { return rows.next(); }
        }
    }

    private static Optional<Check> find(Connection connection, CheckScope scope, UUID checkId) throws SQLException {
        String sql = "WITH caller(client_id,owner) AS (SELECT ?::bigint,?::varchar) "
                + "SELECT cr.public_id,pr.name,pr.release_number,cr.created_at,cr.created_by,cr.state,cr.completed_at "
                + "FROM check_record cr JOIN profile_release pr ON pr.id=cr.profile_release_id CROSS JOIN caller "
                + "WHERE cr.client_id=caller.client_id AND cr.public_id=?" + OWNER_FILTER;
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId());
            statement.setString(2, scope.owner());
            statement.setObject(3, checkId);
            try (var rows = statement.executeQuery()) { return rows.next() ? Optional.of(map(rows)) : Optional.empty(); }
        }
    }

    private static Check map(java.sql.ResultSet row) throws SQLException {
        OffsetDateTime created = row.getObject("created_at", OffsetDateTime.class);
        return new Check(row.getObject("public_id", UUID.class), row.getString("name"), row.getInt("release_number"),
                created.toInstant(), row.getString("created_by"), CheckState.valueOf(row.getString("state")),
                row.getObject("completed_at", OffsetDateTime.class) == null ? null
                        : row.getObject("completed_at", OffsetDateTime.class).toInstant());
    }

    private static RuntimeException persistenceFailure(SQLException failure) {
        return new IllegalStateException("Check persistence failed", failure);
    }

    private record ProfileReleaseRow(long id) { }
}
