package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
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
    public CheckEntry putQuantity(CheckScope scope, UUID checkId, long unitId, long assignmentId, BigDecimal quantity, String actor) {
        return mutate(scope, checkId, unitId, assignmentId, state -> CheckItemRules.setQuantity(state, quantity), null,
                (connection, changed, version) -> followUpDefaultQuantity(connection, scope, unitId, assignmentId,
                        changed.quantity(), actor, version));
    }

    @Override
    public CheckEntry putRating(CheckScope scope, UUID checkId, long unitId, long assignmentId, long qualityId, BigDecimal value) {
        return mutate(scope, checkId, unitId, assignmentId, state -> CheckItemRules.setRating(state, qualityId, value), qualityId);
    }

    @Override
    public CheckEntry putRatingNote(CheckScope scope, UUID checkId, long unitId, long assignmentId, long qualityId,
            boolean notRated, String comment) {
        return mutate(scope, checkId, unitId, assignmentId,
                state -> CheckItemRules.setRatingNote(state, qualityId, notRated, comment), qualityId);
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
                    long qualityId = entry.getKey();
                    if (!sameLine(current, changed, qualityId)) {
                        persistLine(connection, scope, checkId, unitId, assignmentId, qualityId, version, RatingLine.of(changed, qualityId));
                    }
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

    /** Step that runs in the transaction of a write, after the item row was persisted. */
    @FunctionalInterface
    private interface AfterPersist { void run(Connection connection, CheckEntry changed, long[] version) throws SQLException; }

    private CheckEntry mutate(CheckScope scope, UUID checkId, long unitId, long assignmentId,
            java.util.function.UnaryOperator<CheckEntry> mutation, Long qualityId) {
        return mutate(scope, checkId, unitId, assignmentId, mutation, qualityId, null);
    }

    private CheckEntry mutate(CheckScope scope, UUID checkId, long unitId, long assignmentId,
            java.util.function.UnaryOperator<CheckEntry> mutation, Long qualityId, AfterPersist afterPersist) {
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
                if (afterPersist != null) afterPersist.run(connection, changed, version);
                if (qualityId != null && !sameLine(current, changed, qualityId)) {
                    persistLine(connection, scope, checkId, unitId, assignmentId, qualityId, version, RatingLine.of(changed, qualityId));
                }
                boolean itemReasonAdded = qualityId == null && current.reason() == null && changed.reason() != null;
                if (itemReasonAdded) {
                    deleteAllRatings(connection, scope, checkId, unitId, assignmentId);
                }
                if (changed.isEmpty()) deleteEmptyItem(connection, scope, checkId, unitId, assignmentId);
                return changed;
            });
        } catch (SQLException failure) {
            if ("23503".equals(failure.getSQLState())) throw new CheckItemNotFoundException();
            throw new IllegalStateException("Check entry write failed", failure);
        }
    }

    /**
     * Implicit default quantity: an accepted, non-empty quantity becomes the default quantity of the check element in the
     * draft (created if missing, then marked automatic; otherwise only the default quantity changes, no version or stamp).
     * Creates no unit or assignment: unit and assignment are addressed through the origin of the frozen
     * rows and must still exist in the draft of the same tenant, otherwise nothing is written (no error). The key share
     * locks keep a concurrent delete of unit or assignment from failing this transaction on the foreign key.
     */
    private static void followUpDefaultQuantity(Connection connection, CheckScope scope, long unitId,
            long assignmentId, BigDecimal quantity, String actor, long[] version) throws SQLException {
        if (quantity == null) return;
        String sql = "INSERT INTO check_element(unit_under_test_id,categorized_check_element_type_id,category_id,"
                + "default_quantity,created_by,updated_by,auto_created) "
                + "SELECT u.id,a.id,u.category_id,?::numeric,?::varchar,?::varchar,true "
                + "FROM check_record cr "
                + "JOIN release_unit_under_test ru ON ru.id=? AND ru.schema_release_id=cr.schema_release_id "
                + "JOIN release_categorized_check_element_type ra ON ra.id=? AND ra.schema_release_id=cr.schema_release_id "
                + "AND ra.category_id=ru.category_id "
                + "JOIN unit_under_test u ON u.id=ru.origin_id "
                + "JOIN categorized_check_element_type a ON a.id=ra.origin_id AND a.category_id=u.category_id "
                + "JOIN check_schema s ON s.id=u.check_schema_id AND s.client_id=cr.client_id AND a.check_schema_id=s.id "
                + "WHERE cr.id=? AND cr.client_id=? "
                + "FOR KEY SHARE OF u, a "
                + "ON CONFLICT (unit_under_test_id, categorized_check_element_type_id) "
                + "DO UPDATE SET default_quantity=EXCLUDED.default_quantity "
                + "WHERE check_element.default_quantity IS DISTINCT FROM EXCLUDED.default_quantity";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setBigDecimal(1, quantity);
            statement.setString(2, actor);
            statement.setString(3, actor);
            statement.setLong(4, unitId);
            statement.setLong(5, assignmentId);
            statement.setLong(6, version[0]);
            statement.setLong(7, scope.clientId());
            statement.executeUpdate();
        }
    }

    static boolean sameRating(BigDecimal left, BigDecimal right) {
        return left == right || left != null && right != null && left.compareTo(right) == 0;
    }

    private static boolean sameLine(CheckEntry current, CheckEntry changed, long qualityId) {
        RatingLine before = RatingLine.of(current, qualityId);
        RatingLine after = RatingLine.of(changed, qualityId);
        return sameRating(before.value(), after.value()) && java.util.Objects.equals(before.text(), after.text())
                && before.notRated() == after.notRated();
    }

    /** The three persisted facets of one row: value, own text (comment or justification) and the explicit "not rated" state. */
    private record RatingLine(BigDecimal value, String text, boolean notRated) {
        static RatingLine of(CheckEntry entry, long qualityId) {
            String justification = entry.notRated().get(qualityId);
            if (justification != null) return new RatingLine(null, justification, true);
            return new RatingLine(entry.ratings().get(qualityId), entry.comments().get(qualityId), false);
        }

        boolean isEmpty() { return value == null && text == null && !notRated; }
    }

    /** First statement of every write: tenant/owner filtered check row lock. */
    private static long[] visibleCheck(Connection connection, CheckScope scope, UUID checkId, boolean lock) throws SQLException {
        String sql = "SELECT id,profile_release_id,schema_release_id,state FROM check_record "
                + "WHERE client_id=? AND public_id=? AND (?::varchar IS NULL OR created_by=?)";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, scope.clientId()); statement.setObject(2, checkId);
            statement.setString(3, scope.owner()); statement.setString(4, scope.owner());
            try (var rows = statement.executeQuery()) {
                if (!rows.next()) throw new NotFoundException(ErrorCodes.CHECK_NOT_FOUND);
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
            try (var rows = statement.executeQuery()) { if (!rows.next()) throw new NotFoundException(ErrorCodes.CHECK_NOT_FOUND); }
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
        Map<Long, String> comments = new HashMap<>();
        try (var statement = connection.prepareStatement("SELECT r.quality_element_type_id,r.value,r.comment,r.not_rated FROM check_rating r "
                + "JOIN check_record cr ON cr.id=r.check_id WHERE cr.client_id=? AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) "
                + "AND r.unit_id=? AND r.categorized_check_element_type_id=?")) {
            statement.setLong(1,scope.clientId()); statement.setObject(2, checkId); statement.setString(3,scope.owner()); statement.setString(4,scope.owner());
            statement.setLong(5, unitId); statement.setLong(6, assignmentId);
            try (var rows = statement.executeQuery()) {
                while (rows.next()) {
                    long qualityId = rows.getLong(1);
                    BigDecimal value = rows.getBigDecimal(2);
                    String comment = rows.getString(3);
                    if (rows.getBoolean(4)) {
                        notRated.put(qualityId, comment);
                    } else {
                        if (value != null) ratings.put(qualityId, value);
                        if (comment != null) comments.put(qualityId, comment);
                    }
                }
            }
        }
        return new CheckEntry(quantity, reason, ratings, notRated, comments, loadUnitReason(connection, scope, checkId, unitId));
    }

    private static CheckEntry loadUnit(Connection connection, CheckScope scope, UUID checkId, long unitId) throws SQLException {
        return new CheckEntry(null, null, Map.of(), Map.of(), Map.of(), loadUnitReason(connection, scope, checkId, unitId));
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

    /**
     * Writes the whole row (value, comment, state) taken over from the entry changed under the check lock; an empty row
     * is the missing record. Not incremental: every writer holds the check lock and loaded the row after taking it.
     */
    private static void persistLine(Connection connection, CheckScope scope, UUID checkId, long unitId, long assignmentId,
            long qualityId, long[] version, RatingLine line) throws SQLException {
        if (line.isEmpty()) {
            deleteLine(connection, scope, checkId, unitId, assignmentId, qualityId);
            return;
        }
        String sql = "INSERT INTO check_rating(check_id,profile_release_id,schema_release_id,unit_id,categorized_check_element_type_id,quality_element_type_id,value,comment,not_rated) "
                + "SELECT cr.id,cr.profile_release_id,cr.schema_release_id,?,?,?,?,?,? FROM check_record cr WHERE cr.id=? AND cr.client_id=? AND cr.public_id=? "
                + "AND (?::varchar IS NULL OR cr.created_by=?) ON CONFLICT(check_id,unit_id,categorized_check_element_type_id,quality_element_type_id) "
                + "DO UPDATE SET value=EXCLUDED.value,comment=EXCLUDED.comment,not_rated=EXCLUDED.not_rated";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, unitId); statement.setLong(2, assignmentId); statement.setLong(3, qualityId);
            statement.setBigDecimal(4, line.value()); statement.setString(5, line.text()); statement.setBoolean(6, line.notRated());
            statement.setLong(7, version[0]); statement.setLong(8, scope.clientId()); statement.setObject(9, checkId);
            statement.setString(10, scope.owner()); statement.setString(11, scope.owner());
            if (statement.executeUpdate() != 1) throw new CheckItemNotFoundException();
        }
    }

    private static void deleteLine(Connection connection, CheckScope scope, UUID checkId, long unitId, long assignmentId,
            long qualityId) throws SQLException {
        try (var statement = connection.prepareStatement("DELETE FROM check_rating r USING check_record cr WHERE r.check_id=cr.id "
                + "AND cr.client_id=? AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?) AND r.unit_id=? "
                + "AND r.categorized_check_element_type_id=? AND r.quality_element_type_id=?")) {
            statement.setLong(1, scope.clientId()); statement.setObject(2, checkId); statement.setString(3, scope.owner());
            statement.setString(4, scope.owner()); statement.setLong(5, unitId); statement.setLong(6, assignmentId);
            statement.setLong(7, qualityId); statement.executeUpdate();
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
