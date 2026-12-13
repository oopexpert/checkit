package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.CheckEntryRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.check.CheckCompletedException;
import de.oopexpert.checkit.domain.check.CheckEntry;
import de.oopexpert.checkit.domain.check.CheckItemNotFoundException;
import de.oopexpert.checkit.domain.check.CheckItemRules;
import de.oopexpert.checkit.domain.check.CheckEntryKey;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.check.UnitExclusionRules;
import de.oopexpert.oopdi.annotation.Injectable;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Injectable(profiles = "prod")
public class JdbcCheckEntryRepository extends CheckEntryRepositoryPort {
    private final DataSourcePort source;

    public JdbcCheckEntryRepository(DataSourcePort source) { this.source = source; }

    @Override
    public CheckEntryKey resolve(CheckScope scope, UUID checkId, String unit, String item, String quality) {
        try {
            return Transactions.runReadOnly(source, connection -> resolveNames(connection, scope, checkId, unit, item, quality));
        } catch (SQLException failure) { throw new IllegalStateException("Check entry lookup failed", failure); }
    }

    private static CheckEntryKey resolveNames(Connection connection, CheckScope scope, UUID checkId,
            String unit, String item, String quality) throws SQLException {
        String sql = "SELECT u.id,a.id,qt.id FROM check_record cr "
                + "JOIN release_unit_under_test u ON u.schema_release_id=cr.schema_release_id AND u.name=? "
                + "JOIN release_categorized_check_element_type a ON a.schema_release_id=cr.schema_release_id "
                + "AND a.category_id=u.category_id JOIN release_check_element_type et ON et.id=a.check_element_type_id AND et.name=? ";
        if (quality != null) sql += "JOIN release_quality_element q ON q.schema_release_id=cr.schema_release_id "
                + "AND q.categorized_check_element_type_id=a.id JOIN release_quality_element_type qt "
                + "ON qt.id=q.quality_element_type_id AND qt.profile_release_id=cr.profile_release_id AND qt.name=? ";
        else sql += "JOIN release_quality_element q ON q.schema_release_id=cr.schema_release_id "
                + "AND q.categorized_check_element_type_id=a.id JOIN release_quality_element_type qt "
                + "ON qt.id=q.quality_element_type_id AND qt.profile_release_id=cr.profile_release_id ";
        sql += "WHERE cr.client_id=? AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?)";
        try (var statement = connection.prepareStatement(sql)) {
            int p = 1;
            statement.setString(p++, unit); statement.setString(p++, item);
            if (quality != null) statement.setString(p++, quality);
            statement.setLong(p++, scope.clientId()); statement.setObject(p++, checkId);
            statement.setString(p++, scope.owner()); statement.setString(p, scope.owner());
            try (var rows = statement.executeQuery()) {
                if (!rows.next()) throw new CheckItemNotFoundException();
                return new CheckEntryKey(rows.getLong(1), rows.getLong(2), rows.getLong(3));
            }
        }
    }

    @Override
    public CheckEntry putQuantity(CheckScope scope, UUID checkId, long unitId, long assignmentId, BigDecimal quantity) {
        return mutate(scope, checkId, unitId, assignmentId, state -> CheckItemRules.setQuantity(state, quantity), null);
    }

    @Override
    public CheckEntry putRating(CheckScope scope, UUID checkId, long unitId, long assignmentId, long qualityId, BigDecimal value) {
        return mutate(scope, checkId, unitId, assignmentId, state -> CheckItemRules.setRating(state, qualityId, value), qualityId);
    }

    @Override
    public CheckEntry putRatingReason(CheckScope scope, UUID checkId, long unitId, long assignmentId, long qualityId, String reason) {
        return mutate(scope, checkId, unitId, assignmentId,
                state -> CheckItemRules.setRatingReason(state, qualityId, reason), qualityId);
    }

    @Override
    public CheckEntry putRatings(CheckScope scope, UUID checkId, long unitId, long assignmentId, Map<Long, BigDecimal> values) {
        try {
            return Transactions.run(source, connection -> {
                lockCheck(connection, scope, checkId);
                long[] version = visibleCheck(connection, scope, checkId, false);
                requireOpen(connection, scope, checkId);
                for (var entry : values.entrySet()) {
                    requireItem(connection, scope, checkId, version, unitId, assignmentId, entry.getKey());
                }
                requireUnitIncluded(connection, scope, checkId, unitId);
                CheckEntry current = load(connection, scope, checkId, unitId, assignmentId);
                CheckEntry changed = current;
                for (var entry : values.entrySet()) {
                    changed = CheckItemRules.setRating(changed, entry.getKey(), entry.getValue());
                }
                if (!changed.isEmpty()
                        && persistItem(connection, new CheckScope(scope.clientId(), null), checkId, unitId, assignmentId, version, changed) == 0) {
                    throw new CheckItemNotFoundException();
                }
                for (var entry : values.entrySet()) {
                    persistRating(connection, scope, checkId, unitId, assignmentId, entry.getKey(), version,
                            changed.ratings().get(entry.getKey()));
                }
                if (changed.isEmpty()) deleteEmptyItem(connection, scope, checkId, unitId, assignmentId);
                return changed;
            });
        } catch (SQLException failure) {
            if ("23503".equals(failure.getSQLState())) throw new CheckItemNotFoundException();
            throw new IllegalStateException("Check entry write failed", failure);
        }
    }

    @Override
    public CheckEntry putReason(CheckScope scope, UUID checkId, long unitId, long assignmentId, String reason) {
        return mutate(scope, checkId, unitId, assignmentId, state -> CheckItemRules.setReason(state, reason), null);
    }

    @Override
    public long resolveUnit(CheckScope scope, UUID checkId, String unit) {
        String sql = "SELECT u.id FROM check_record cr JOIN release_unit_under_test u ON u.schema_release_id=cr.schema_release_id "
                + "WHERE cr.client_id=? AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) AND u.name=?";
        try (var connection = source.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId()); statement.setObject(2, checkId);
            statement.setString(3, scope.owner()); statement.setString(4, scope.owner()); statement.setString(5, unit);
            try (var rows = statement.executeQuery()) {
                if (!rows.next()) throw new CheckItemNotFoundException();
                return rows.getLong(1);
            }
        } catch (SQLException failure) { throw new IllegalStateException("Check unit lookup failed", failure); }
    }

    @Override
    public CheckEntry putUnitReason(CheckScope scope, UUID checkId, long unitId, String reason) {
        String normalized = UnitExclusionRules.normalizeReason(reason);
        try {
            return Transactions.run(source, connection -> {
                lockCheck(connection, scope, checkId);
                long[] version = visibleCheck(connection, scope, checkId, false);
                requireOpen(connection, scope, checkId);
                requireUnit(connection, scope, checkId, version, unitId);
                CheckEntry current = loadUnit(connection, scope, checkId, unitId);
                CheckEntry changed = UnitExclusionRules.setReason(current, normalized);
                if (normalized != null) {
                    deleteUnitRatings(connection, scope, checkId, unitId);
                    deleteUnitItems(connection, scope, checkId, unitId);
                    persistUnitReason(connection, scope, checkId, version, unitId, normalized);
                } else {
                    deleteUnitReason(connection, scope, checkId, unitId);
                }
                return changed;
            });
        } catch (SQLException failure) {
            if ("23503".equals(failure.getSQLState())) throw new CheckItemNotFoundException();
            throw new IllegalStateException("Check unit exclusion write failed", failure);
        }
    }

    @Override
    public CheckEntry find(CheckScope scope, UUID checkId, long unitId, long assignmentId) {
        try {
            return Transactions.runReadOnly(source, connection -> {
                long[] version = visibleCheck(connection, scope, checkId, false);
                requireItem(connection, scope, checkId, version, unitId, assignmentId, null);
                return load(connection, scope, checkId, unitId, assignmentId);
            });
        } catch (SQLException failure) { throw new IllegalStateException("Check entry read failed", failure); }
    }

    private CheckEntry mutate(CheckScope scope, UUID checkId, long unitId, long assignmentId,
            java.util.function.UnaryOperator<CheckEntry> mutation, Long qualityId) {
        try {
            return Transactions.run(source, connection -> {
                lockCheck(connection, scope, checkId);
                long[] version = visibleCheck(connection, scope, checkId, false);
                requireOpen(connection, scope, checkId);
                requireItem(connection, scope, checkId, version, unitId, assignmentId, qualityId);
                requireUnitIncluded(connection, scope, checkId, unitId);
                CheckEntry current = load(connection, scope, checkId, unitId, assignmentId);
                CheckEntry changed = mutation.apply(current);
                if (!changed.isEmpty()
                        && persistItem(connection, new CheckScope(scope.clientId(), null), checkId, unitId, assignmentId, version, changed) == 0) {
                    throw new CheckItemNotFoundException();
                }
                if (qualityId != null && !java.util.Objects.equals(current.ratings().get(qualityId), changed.ratings().get(qualityId))) {
                    persistRating(connection, scope, checkId, unitId, assignmentId, qualityId, version, changed.ratings().get(qualityId));
                }
                if (qualityId != null && !java.util.Objects.equals(current.notRated().get(qualityId), changed.notRated().get(qualityId))) {
                    persistRatingReason(connection, scope, checkId, unitId, assignmentId, qualityId, version,
                            changed.notRated().get(qualityId));
                }
                if (changed.quantity() != null && changed.quantity().signum() == 0) {
                    deleteZeroRatings(connection, scope, checkId, unitId, assignmentId);
                }
                boolean itemReasonAdded = qualityId == null && current.reason() == null && changed.reason() != null;
                if (itemReasonAdded) {
                    deleteAllRatings(connection, scope, checkId, unitId, assignmentId);
                } else if (qualityId == null && !current.ratings().equals(changed.ratings())) {
                    deleteRatingsNotRetained(connection, scope, checkId, unitId, assignmentId, changed.ratings());
                }
                if (changed.isEmpty()) deleteEmptyItem(connection, scope, checkId, unitId, assignmentId);
                return changed;
            });
        } catch (SQLException failure) {
            if ("23503".equals(failure.getSQLState())) throw new CheckItemNotFoundException();
            throw new IllegalStateException("Check entry write failed", failure);
        }
    }

    /** First statement of every write: tenant/owner filtered check row lock. */
    private static long[] visibleCheck(Connection connection, CheckScope scope, UUID checkId, boolean lock) throws SQLException {
        String sql = "SELECT id,profile_release_id,schema_release_id,state FROM check_record "
                + "WHERE client_id=? AND public_id=? AND (?::varchar IS NULL OR created_by=?)";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId()); statement.setObject(2, checkId);
            statement.setString(3, scope.owner()); statement.setString(4, scope.owner());
            try (var rows = statement.executeQuery()) {
                if (!rows.next()) throw new NotFoundException("CHECK_NOT_FOUND");
                return new long[] { rows.getLong("id"), rows.getLong("profile_release_id"), rows.getLong("schema_release_id") };
            }
        }
    }

    private static void requireOpen(Connection connection, CheckScope scope, UUID checkId) throws SQLException {
        try (var statement = connection.prepareStatement("SELECT state FROM check_record WHERE client_id=? AND public_id=? "
                + "AND (?::varchar IS NULL OR created_by=?)")) {
            statement.setLong(1, scope.clientId()); statement.setObject(2, checkId);
            statement.setString(3, scope.owner()); statement.setString(4, scope.owner());
            try (var rows = statement.executeQuery()) { if (rows.next() && !"OPEN".equals(rows.getString(1))) throw new CheckCompletedException(); }
        }
    }

    private static void lockCheck(Connection connection, CheckScope scope, UUID checkId) throws SQLException {
        String sql = "SELECT id,profile_release_id,schema_release_id,state FROM check_record "
                + "WHERE client_id=? AND public_id=? AND (?::varchar IS NULL OR created_by=?) FOR UPDATE";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId()); statement.setObject(2, checkId);
            statement.setString(3, scope.owner()); statement.setString(4, scope.owner());
            try (var rows = statement.executeQuery()) { if (!rows.next()) throw new NotFoundException("CHECK_NOT_FOUND"); }
        }
    }

    private static void requireItem(Connection connection, CheckScope scope, UUID checkId, long[] version, long unitId,
            long assignmentId, Long qualityId) throws SQLException {
        String sql = "SELECT 1 FROM check_record cr JOIN release_unit_under_test u ON u.schema_release_id=cr.schema_release_id "
                + "JOIN release_categorized_check_element_type a ON a.schema_release_id=u.schema_release_id AND a.id=? "
                + "AND a.category_id=u.category_id WHERE cr.id=? AND cr.client_id=? AND cr.public_id=? "
                + "AND (?::varchar IS NULL OR cr.created_by=?) AND u.id=? AND u.schema_release_id=?";
        if (qualityId != null) sql = sql.substring(0, sql.indexOf(" WHERE"))
                + " JOIN release_quality_element q ON q.schema_release_id=a.schema_release_id AND q.categorized_check_element_type_id=a.id "
                + "JOIN release_quality_element_type qt ON qt.id=q.quality_element_type_id AND qt.profile_release_id=? WHERE"
                + sql.substring(sql.indexOf(" WHERE") + 6) + " AND qt.id=?";
        try (var statement = connection.prepareStatement(sql)) {
            int parameter = 1;
            statement.setLong(parameter++, assignmentId);
            if (qualityId != null) statement.setLong(parameter++, version[1]);
            statement.setLong(parameter++, version[0]); statement.setLong(parameter++, scope.clientId()); statement.setObject(parameter++, checkId);
            statement.setString(parameter++, scope.owner()); statement.setString(parameter++, scope.owner()); statement.setLong(parameter++, unitId);
            statement.setLong(parameter++, version[2]);
            if (qualityId != null) statement.setLong(parameter, qualityId);
            try (var rows = statement.executeQuery()) { if (!rows.next()) throw new CheckItemNotFoundException(); }
        }
    }

    private static CheckEntry load(Connection connection, CheckScope scope, UUID checkId, long unitId, long assignmentId) throws SQLException {
        BigDecimal quantity = null; String reason = null;
        try (var statement = connection.prepareStatement("SELECT ci.quantity,ci.reason,cr.id FROM check_item ci "
                + "JOIN check_record cr ON cr.id=ci.check_id WHERE cr.client_id=? AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) "
                + "AND ci.unit_id=? AND ci.categorized_check_element_type_id=?")) {
            statement.setLong(1,scope.clientId()); statement.setObject(2, checkId); statement.setString(3,scope.owner()); statement.setString(4,scope.owner());
            statement.setLong(5, unitId); statement.setLong(6, assignmentId);
            try (var rows = statement.executeQuery()) { if (rows.next()) { quantity=rows.getBigDecimal(1); reason=rows.getString(2); } }
        }
        Map<Long, BigDecimal> ratings = new HashMap<>();
        Map<Long, String> notRated = new HashMap<>();
        try (var statement = connection.prepareStatement("SELECT r.quality_element_type_id,r.value,r.reason FROM check_rating r "
                + "JOIN check_record cr ON cr.id=r.check_id WHERE cr.client_id=? AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) "
                + "AND r.unit_id=? AND r.categorized_check_element_type_id=?")) {
            statement.setLong(1,scope.clientId()); statement.setObject(2, checkId); statement.setString(3,scope.owner()); statement.setString(4,scope.owner());
            statement.setLong(5, unitId); statement.setLong(6, assignmentId);
            try (var rows = statement.executeQuery()) {
                while (rows.next()) {
                    long qualityId = rows.getLong(1);
                    BigDecimal value = rows.getBigDecimal(2);
                    if (value != null) ratings.put(qualityId, value);
                    else notRated.put(qualityId, rows.getString(3));
                }
            }
        }
        return new CheckEntry(quantity, reason, ratings, notRated, loadUnitReason(connection, scope, checkId, unitId));
    }

    private static CheckEntry loadUnit(Connection connection, CheckScope scope, UUID checkId, long unitId) throws SQLException {
        return new CheckEntry(null, null, Map.of(), Map.of(), loadUnitReason(connection, scope, checkId, unitId));
    }

    private static String loadUnitReason(Connection connection, CheckScope scope, UUID checkId, long unitId) throws SQLException {
        String sql = "SELECT e.reason FROM check_unit_exclusion e JOIN check_record cr ON cr.id=e.check_id "
                + "WHERE cr.client_id=? AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) AND e.unit_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId()); statement.setObject(2, checkId);
            statement.setString(3, scope.owner()); statement.setString(4, scope.owner()); statement.setLong(5, unitId);
            try (var rows = statement.executeQuery()) { return rows.next() ? rows.getString(1) : null; }
        }
    }

    private static void requireUnit(Connection connection, CheckScope scope, UUID checkId, long[] version, long unitId)
            throws SQLException {
        String sql = "SELECT 1 FROM check_record cr JOIN release_unit_under_test u ON u.schema_release_id=cr.schema_release_id "
                + "WHERE cr.id=? AND cr.client_id=? AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) "
                + "AND u.id=? AND u.schema_release_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, version[0]); statement.setLong(2, scope.clientId()); statement.setObject(3, checkId);
            statement.setString(4, scope.owner()); statement.setString(5, scope.owner()); statement.setLong(6, unitId);
            statement.setLong(7, version[2]);
            try (var rows = statement.executeQuery()) { if (!rows.next()) throw new CheckItemNotFoundException(); }
        }
    }

    private static void requireUnitIncluded(Connection connection, CheckScope scope, UUID checkId, long unitId)
            throws SQLException {
        String sql = "SELECT 1 FROM check_unit_exclusion e JOIN check_record cr ON cr.id=e.check_id "
                + "WHERE cr.client_id=? AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) AND e.unit_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId()); statement.setObject(2, checkId);
            statement.setString(3, scope.owner()); statement.setString(4, scope.owner()); statement.setLong(5, unitId);
            try (var rows = statement.executeQuery()) {
                if (rows.next()) throw new de.oopexpert.checkit.domain.check.UnitExcludedException();
            }
        }
    }

    private static void persistUnitReason(Connection connection, CheckScope scope, UUID checkId, long[] version,
            long unitId, String reason) throws SQLException {
        String sql = "INSERT INTO check_unit_exclusion(check_id,profile_release_id,schema_release_id,unit_id,reason) "
                + "SELECT cr.id,cr.profile_release_id,cr.schema_release_id,?,? FROM check_record cr WHERE cr.id=? AND cr.client_id=? "
                + "AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) ON CONFLICT(check_id,unit_id) DO UPDATE SET reason=EXCLUDED.reason";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, unitId); statement.setString(2, reason); statement.setLong(3, version[0]);
            statement.setLong(4, scope.clientId()); statement.setObject(5, checkId);
            statement.setString(6, scope.owner()); statement.setString(7, scope.owner());
            if (statement.executeUpdate() != 1) throw new CheckItemNotFoundException();
        }
    }

    private static void deleteUnitReason(Connection connection, CheckScope scope, UUID checkId, long unitId) throws SQLException {
        String sql = "DELETE FROM check_unit_exclusion e USING check_record cr WHERE e.check_id=cr.id AND cr.client_id=? "
                + "AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) AND e.unit_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId()); statement.setObject(2, checkId);
            statement.setString(3, scope.owner()); statement.setString(4, scope.owner()); statement.setLong(5, unitId);
            statement.executeUpdate();
        }
    }

    private static void deleteUnitRatings(Connection connection, CheckScope scope, UUID checkId, long unitId) throws SQLException {
        String sql = "DELETE FROM check_rating r USING check_record cr WHERE r.check_id=cr.id AND cr.client_id=? "
                + "AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) AND r.unit_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId()); statement.setObject(2, checkId);
            statement.setString(3, scope.owner()); statement.setString(4, scope.owner()); statement.setLong(5, unitId);
            statement.executeUpdate();
        }
    }

    private static void deleteUnitItems(Connection connection, CheckScope scope, UUID checkId, long unitId) throws SQLException {
        String sql = "DELETE FROM check_item i USING check_record cr WHERE i.check_id=cr.id AND cr.client_id=? "
                + "AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) AND i.unit_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId()); statement.setObject(2, checkId);
            statement.setString(3, scope.owner()); statement.setString(4, scope.owner()); statement.setLong(5, unitId);
            statement.executeUpdate();
        }
    }

    static int persistItem(Connection connection, CheckScope scope, UUID checkId, long unitId, long assignmentId,
            long[] version, CheckEntry entry) throws SQLException {
        String sql = "INSERT INTO check_item(check_id,profile_release_id,schema_release_id,unit_id,categorized_check_element_type_id,quantity,reason) "
                + "SELECT cr.id,cr.profile_release_id,cr.schema_release_id,?,?,?,? FROM check_record cr WHERE cr.id=? AND cr.client_id=? "
                + "AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) ON CONFLICT(check_id,unit_id,categorized_check_element_type_id) "
                + "DO UPDATE SET quantity=EXCLUDED.quantity,reason=EXCLUDED.reason";
        try (var statement=connection.prepareStatement(sql)) {
            statement.setLong(1,unitId); statement.setLong(2,assignmentId); statement.setBigDecimal(3,entry.quantity());
            statement.setString(4,entry.reason()); statement.setLong(5,version[0]); statement.setLong(6,scope.clientId());
            statement.setObject(7,checkId); statement.setString(8,scope.owner()); statement.setString(9,scope.owner());
            return statement.executeUpdate();
        }
    }

    private static void persistRating(Connection connection, CheckScope scope, UUID checkId, long unitId, long assignmentId,
            long qualityId, long[] version, BigDecimal value) throws SQLException {
        if (value == null) {
            try (var statement=connection.prepareStatement("DELETE FROM check_rating r USING check_record cr WHERE r.check_id=cr.id "
                    + "AND cr.client_id=? AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) AND r.unit_id=? "
                    + "AND r.categorized_check_element_type_id=? AND r.quality_element_type_id=? AND r.value IS NOT NULL")) {
                statement.setLong(1,scope.clientId()); statement.setObject(2,checkId); statement.setString(3,scope.owner());
                statement.setString(4,scope.owner()); statement.setLong(5,unitId); statement.setLong(6,assignmentId); statement.setLong(7,qualityId); statement.executeUpdate();
            }
            return;
        }
        String sql="INSERT INTO check_rating(check_id,profile_release_id,schema_release_id,unit_id,categorized_check_element_type_id,quality_element_type_id,value) "
                +"SELECT cr.id,cr.profile_release_id,cr.schema_release_id,?,?,?,? FROM check_record cr WHERE cr.id=? AND cr.client_id=? AND cr.public_id=? "
                +"AND (?::varchar IS NULL OR cr.created_by=?) ON CONFLICT(check_id,unit_id,categorized_check_element_type_id,quality_element_type_id) "
                +"DO UPDATE SET value=EXCLUDED.value,reason=NULL";
        try(var statement=connection.prepareStatement(sql)) {
            statement.setLong(1,unitId); statement.setLong(2,assignmentId); statement.setLong(3,qualityId); statement.setBigDecimal(4,value);
            statement.setLong(5,version[0]); statement.setLong(6,scope.clientId()); statement.setObject(7,checkId);
            statement.setString(8,scope.owner()); statement.setString(9,scope.owner()); if(statement.executeUpdate()!=1) throw new CheckItemNotFoundException();
        }
    }

    private static void persistRatingReason(Connection connection, CheckScope scope, UUID checkId, long unitId, long assignmentId,
            long qualityId, long[] version, String reason) throws SQLException {
        if (reason == null) {
            try (var statement = connection.prepareStatement("DELETE FROM check_rating r USING check_record cr WHERE r.check_id=cr.id "
                    + "AND cr.client_id=? AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) AND r.unit_id=? "
                    + "AND r.categorized_check_element_type_id=? AND r.quality_element_type_id=? AND r.value IS NULL")) {
                statement.setLong(1, scope.clientId()); statement.setObject(2, checkId); statement.setString(3, scope.owner());
                statement.setString(4, scope.owner()); statement.setLong(5, unitId); statement.setLong(6, assignmentId);
                statement.setLong(7, qualityId); statement.executeUpdate();
            }
            return;
        }
        String sql = "INSERT INTO check_rating(check_id,profile_release_id,schema_release_id,unit_id,categorized_check_element_type_id,quality_element_type_id,value,reason) "
                + "SELECT cr.id,cr.profile_release_id,cr.schema_release_id,?,?,?,NULL,? FROM check_record cr WHERE cr.id=? AND cr.client_id=? AND cr.public_id=? "
                + "AND (?::varchar IS NULL OR cr.created_by=?) ON CONFLICT(check_id,unit_id,categorized_check_element_type_id,quality_element_type_id) "
                + "DO UPDATE SET value=NULL,reason=EXCLUDED.reason";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, unitId); statement.setLong(2, assignmentId); statement.setLong(3, qualityId); statement.setString(4, reason);
            statement.setLong(5, version[0]); statement.setLong(6, scope.clientId()); statement.setObject(7, checkId);
            statement.setString(8, scope.owner()); statement.setString(9, scope.owner());
            if (statement.executeUpdate() != 1) throw new CheckItemNotFoundException();
        }
    }

    private static void deleteZeroRatings(Connection connection, CheckScope scope, UUID checkId, long unitId, long assignmentId) throws SQLException {
        try (var statement=connection.prepareStatement("DELETE FROM check_rating r USING check_record cr WHERE r.check_id=cr.id AND cr.client_id=? "
                + "AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) AND r.unit_id=? AND r.categorized_check_element_type_id=? AND r.value=0")) {
            statement.setLong(1,scope.clientId()); statement.setObject(2,checkId); statement.setString(3,scope.owner()); statement.setString(4,scope.owner());
            statement.setLong(5,unitId); statement.setLong(6,assignmentId); statement.executeUpdate();
        }
    }

    private static void deleteRatingsNotRetained(Connection connection, CheckScope scope, UUID checkId, long unitId, long assignmentId,
            java.util.Map<Long, BigDecimal> retained) throws SQLException {
        String sql = "DELETE FROM check_rating r USING check_record cr WHERE r.check_id=cr.id AND cr.client_id=? AND cr.public_id=? "
                + "AND (?::varchar IS NULL OR cr.created_by=?) AND r.unit_id=? AND r.categorized_check_element_type_id=? "
                + "AND r.value=0 AND NOT (r.quality_element_type_id=ANY(?))";
        try (var statement=connection.prepareStatement(sql)) {
            Long[] qualityIds = retained.keySet().toArray(Long[]::new);
            statement.setLong(1,scope.clientId()); statement.setObject(2,checkId); statement.setString(3,scope.owner());
            statement.setString(4,scope.owner()); statement.setLong(5,unitId); statement.setLong(6,assignmentId);
            statement.setArray(7,connection.createArrayOf("bigint",qualityIds)); statement.executeUpdate();
        }
    }

    private static void deleteAllRatings(Connection connection, CheckScope scope, UUID checkId, long unitId, long assignmentId)
            throws SQLException {
        String sql = "DELETE FROM check_rating r USING check_record cr WHERE r.check_id=cr.id AND cr.client_id=? AND cr.public_id=? "
                + "AND (?::varchar IS NULL OR cr.created_by=?) AND r.unit_id=? AND r.categorized_check_element_type_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId()); statement.setObject(2, checkId); statement.setString(3, scope.owner());
            statement.setString(4, scope.owner()); statement.setLong(5, unitId); statement.setLong(6, assignmentId);
            statement.executeUpdate();
        }
    }

    private static void deleteEmptyItem(Connection connection, CheckScope scope, UUID checkId, long unitId, long assignmentId)
            throws SQLException {
        String sql = "DELETE FROM check_item i USING check_record cr WHERE i.check_id=cr.id AND cr.client_id=? AND cr.public_id=? "
                + "AND (?::varchar IS NULL OR cr.created_by=?) AND i.unit_id=? AND i.categorized_check_element_type_id=? "
                + "AND NOT EXISTS (SELECT 1 FROM check_rating r WHERE r.check_id=i.check_id AND r.unit_id=i.unit_id "
                + "AND r.categorized_check_element_type_id=i.categorized_check_element_type_id)";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId()); statement.setObject(2, checkId); statement.setString(3, scope.owner());
            statement.setString(4, scope.owner()); statement.setLong(5, unitId); statement.setLong(6, assignmentId);
            statement.executeUpdate();
        }
    }
}
