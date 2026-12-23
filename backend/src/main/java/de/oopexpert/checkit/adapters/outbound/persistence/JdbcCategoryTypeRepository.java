package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.CategoryTypeRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.schema.CategoryTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.schema.CheckElementType;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.schema.Importance;
import de.oopexpert.checkit.domain.schema.Level;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.postgresql.util.PSQLException;

@Injectable(profiles = "prod")
public class JdbcCategoryTypeRepository extends CategoryTypeRepositoryPort {
    private static final String ASSIGNMENT_SELECT = "SELECT a.id, t.name, t.name_key, t.unit, a.importance, a.level, a.version "
            + "FROM categorized_check_element_type a JOIN check_schema s ON s.id=a.check_schema_id "
            + "JOIN category c ON c.id=a.category_id AND c.check_schema_id=a.check_schema_id "
            + "JOIN check_element_type t ON t.id=a.check_element_type_id AND t.check_schema_id=a.check_schema_id ";
    private final DataSourcePort dataSource;

    public JdbcCategoryTypeRepository(DataSourcePort dataSource) { this.dataSource = dataSource; }

    @Override
    public List<CategoryTypeAssignment> findAllByCategory(long clientId, long categoryId) {
        String sql = ASSIGNMENT_SELECT + "WHERE s.client_id=? AND a.category_id=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, categoryId);
            try (var rows = statement.executeQuery()) {
                List<CategoryTypeAssignment> assignments = new ArrayList<>();
                while (rows.next()) assignments.add(map(rows));
                return List.copyOf(assignments);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Optional<CategoryTypeAssignment> findByTypeNameKey(long clientId, long categoryId, String typeNameKey) {
        String sql = ASSIGNMENT_SELECT + "WHERE s.client_id=? AND a.category_id=? AND t.name_key=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, categoryId);
            statement.setString(3, typeNameKey);
            try (var row = statement.executeQuery()) {
                return row.next() ? Optional.of(map(row)) : Optional.empty();
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public CategoryTypeAssignment create(long clientId, long categoryId, CheckElementType type, Importance importance,
            Level level, String actor) {
        String insert = "INSERT INTO categorized_check_element_type(check_schema_id,category_id,check_element_type_id,importance,level,created_by,updated_by) "
                + "SELECT s.id,?,?,?,?,?,? FROM check_schema s WHERE s.client_id=? RETURNING id";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(insert)) {
            statement.setLong(1, categoryId);
            statement.setLong(2, type.id());
            statement.setInt(3, importance.value());
            statement.setInt(4, level.value());
            statement.setString(5, actor);
            statement.setString(6, actor);
            statement.setLong(7, clientId);
            long id;
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new NotFoundException(ErrorCodes.CLIENT_NOT_FOUND);
                id = row.getLong("id");
            }
            return findById(connection, clientId, id);
        } catch (SQLException failure) {
            throw mapConstraintFailure(failure);
        }
    }

    @Override
    public CategoryTypeAssignment change(long clientId, CategoryTypeAssignment current, Importance importance, Level level,
            String actor, long expectedVersion) {
        String update = "UPDATE categorized_check_element_type a SET importance=?, level=?, updated_by=?, updated_at=now(), version=a.version+1 "
                + "FROM check_schema s WHERE a.check_schema_id=s.id AND s.client_id=? AND a.id=? AND a.version=? RETURNING a.id";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(update)) {
            statement.setInt(1, importance.value());
            statement.setInt(2, level.value());
            statement.setString(3, actor);
            statement.setLong(4, clientId);
            statement.setLong(5, current.id());
            statement.setLong(6, expectedVersion);
            long id;
            try (var row = statement.executeQuery()) {
                if (!row.next()) id = -1;
                else id = row.getLong("id");
            }
            if (id >= 0) return findById(connection, clientId, id);
            if (!exists(connection, clientId, current.id())) throw new NotFoundException(ErrorCodes.CATEGORY_TYPE_NOT_FOUND);
            throw new VersionConflictException();
        } catch (SQLException failure) {
            throw mapConstraintFailure(failure);
        }
    }

    @Override
    public void delete(long clientId, long assignmentId) {
        try {
            Transactions.run(dataSource, connection -> {
                lockAssignment(connection, clientId, assignmentId);
                deleteAutoCreatedCheckElements(connection, clientId, assignmentId);
                deleteAssignment(connection, clientId, assignmentId);
                return null;
            });
        } catch (SQLException failure) {
            throw removalFailure(failure);
        }
    }

    /**
     * First statement of the removal: lock order is always parent row first, then check element row (like the follow-up of
     * an inspector, which holds a key share on the assignment before it touches the check element). Without it a
     * concurrent follow-up and this removal wait for each other (deadlock).
     */
    private static void lockAssignment(java.sql.Connection connection, long clientId, long assignmentId) throws SQLException {
        String sql = "SELECT a.id FROM categorized_check_element_type a JOIN check_schema s ON s.id=a.check_schema_id "
                + "WHERE s.client_id=? AND a.id=? FOR UPDATE OF a";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, assignmentId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new NotFoundException(ErrorCodes.CATEGORY_TYPE_NOT_FOUND);
            }
        }
    }

    /**
     * Check elements that only exist because an inspector entered a quantity carry no manual maintenance and go away
     * with the assignment. They are deleted in the transaction of the assignment, so a blocked removal (quality element,
     * manually maintained check element) rolls this statement back and loses no default quantity.
     */
    private static void deleteAutoCreatedCheckElements(java.sql.Connection connection, long clientId, long assignmentId)
            throws SQLException {
        String sql = "DELETE FROM check_element e USING unit_under_test u, check_schema s "
                + "WHERE e.unit_under_test_id=u.id AND u.check_schema_id=s.id AND s.client_id=? "
                + "AND e.categorized_check_element_type_id=? AND e.auto_created";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, assignmentId);
            statement.executeUpdate();
        }
    }

    private static void deleteAssignment(java.sql.Connection connection, long clientId, long assignmentId) throws SQLException {
        String sql = "DELETE FROM categorized_check_element_type a USING check_schema s "
                + "WHERE a.check_schema_id=s.id AND s.client_id=? AND a.id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, assignmentId);
            if (statement.executeUpdate() == 0) throw new NotFoundException(ErrorCodes.CATEGORY_TYPE_NOT_FOUND);
        }
    }

    @Override
    public List<String> findUnitNamesUsing(long clientId, long assignmentId) {
        String sql = "SELECT u.name FROM check_element e JOIN unit_under_test u ON u.id=e.unit_under_test_id "
                + "JOIN check_schema s ON s.id=u.check_schema_id "
                + "WHERE s.client_id=? AND e.categorized_check_element_type_id=? AND NOT e.auto_created";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, assignmentId);
            try (var rows = statement.executeQuery()) {
                List<String> names = new ArrayList<>();
                while (rows.next()) names.add(rows.getString("name"));
                return List.copyOf(names);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public List<String> findProfileNamesUsing(long clientId, long assignmentId) {
        String sql = "SELECT DISTINCT p.name FROM quality_element q "
                + "JOIN categorized_check_element_type a ON a.id=q.categorized_check_element_type_id "
                + "JOIN check_profile p ON p.id=q.check_profile_id "
                + "JOIN check_schema s ON s.id=p.check_schema_id WHERE s.client_id=? AND a.id=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, assignmentId);
            try (var rows = statement.executeQuery()) {
                List<String> names = new ArrayList<>();
                while (rows.next()) names.add(rows.getString("name"));
                return List.copyOf(names);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    static RuntimeException removalFailure(SQLException failure) {
        return Transactions.removalFailure(failure);
    }

    private static CategoryTypeAssignment findById(java.sql.Connection connection, long clientId, long id) throws SQLException {
        String sql = ASSIGNMENT_SELECT + "WHERE s.client_id=? AND a.id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, id);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new NotFoundException(ErrorCodes.CATEGORY_TYPE_NOT_FOUND);
                return map(row);
            }
        }
    }

    private static boolean exists(java.sql.Connection connection, long clientId, long id) throws SQLException {
        String sql = "SELECT 1 FROM categorized_check_element_type a JOIN check_schema s ON s.id=a.check_schema_id "
                + "WHERE s.client_id=? AND a.id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, id);
            try (var row = statement.executeQuery()) { return row.next(); }
        }
    }

    private static CategoryTypeAssignment map(java.sql.ResultSet row) throws SQLException {
        return new CategoryTypeAssignment(row.getLong("id"),
                CheckElementTypeName.rehydrate(row.getString("name"), row.getString("name_key")), row.getString("unit"),
                Importance.rehydrate(row.getInt("importance")), Level.rehydrate(row.getInt("level")), row.getLong("version"));
    }

    private static RuntimeException mapConstraintFailure(SQLException failure) {
        String constraint = failure instanceof PSQLException postgres && postgres.getServerErrorMessage() != null
                ? postgres.getServerErrorMessage().getConstraint() : null;
        return mapConstraintFailure(failure.getSQLState(), constraint, failure);
    }

    /** Maps a rejected value by constraint name: a rejected level must never be reported as importance. */
    static RuntimeException mapConstraintFailure(String sqlState, String constraint, SQLException failure) {
        if ("23505".equals(sqlState)) return new CategoryTypeAlreadyExistsException();
        if ("23514".equals(sqlState)) {
            if ("ck_cct_level".equals(constraint)) return levelOutOfRange();
            if ("ck_cct_importance".equals(constraint)) return importanceOutOfRange();
            return persistenceFailure(failure);
        }
        if ("23503".equals(sqlState)) {
            if ("fk_cct_type_schema".equals(constraint)) return unknownType();
            if ("fk_cct_category_schema".equals(constraint)) return new NotFoundException(ErrorCodes.CATEGORY_NOT_FOUND);
        }
        return persistenceFailure(failure);
    }

    private static ValidationException importanceOutOfRange() {
        return new ValidationException(List.of(new FieldError("importance", ErrorCodes.IMPORTANCE_OUT_OF_RANGE, Map.of("min", Importance.MIN,
                "max", Importance.MAX))));
    }

    private static ValidationException levelOutOfRange() {
        return new ValidationException(List.of(new FieldError("level", ErrorCodes.LEVEL_OUT_OF_RANGE, Map.of("min", Level.MIN,
                "max", Level.MAX))));
    }

    private static ValidationException unknownType() {
        return new ValidationException(List.of(new FieldError("checkElementType", ErrorCodes.CHECK_ELEMENT_TYPE_UNKNOWN)));
    }

    private static RuntimeException persistenceFailure(SQLException failure) {
        return new IllegalStateException("Category type persistence failed", failure);
    }
}
