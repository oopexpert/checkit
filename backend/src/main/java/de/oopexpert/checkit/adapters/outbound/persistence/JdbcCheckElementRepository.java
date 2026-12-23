package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.CheckElementRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.schema.CategoryTypeAssignment;
import de.oopexpert.checkit.domain.schema.CheckElement;
import de.oopexpert.checkit.domain.schema.CheckElementAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.schema.DefaultQuantity;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Types;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.postgresql.util.PSQLException;

@Injectable(profiles = "prod")
public class JdbcCheckElementRepository extends CheckElementRepositoryPort {
    private static final String SELECT = "SELECT e.id,t.name,t.name_key,t.unit,e.default_quantity,e.version FROM check_element e "
            + "JOIN unit_under_test u ON u.id=e.unit_under_test_id "
            + "JOIN check_schema s ON s.id=u.check_schema_id "
            + "JOIN categorized_check_element_type a ON a.id=e.categorized_check_element_type_id AND a.category_id=e.category_id "
            + "JOIN check_element_type t ON t.id=a.check_element_type_id AND t.check_schema_id=a.check_schema_id ";
    private final DataSourcePort dataSource;

    public JdbcCheckElementRepository(DataSourcePort dataSource) { this.dataSource = dataSource; }

    @Override
    public List<CheckElement> findAllByUnit(long clientId, long unitId) {
        String sql = SELECT + "WHERE s.client_id=? AND e.unit_under_test_id=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, unitId);
            try (var rows = statement.executeQuery()) {
                List<CheckElement> result = new ArrayList<>();
                while (rows.next()) result.add(map(rows));
                return List.copyOf(result);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Optional<CheckElement> findByTypeNameKey(long clientId, long unitId, String typeNameKey) {
        String sql = SELECT + "WHERE s.client_id=? AND e.unit_under_test_id=? AND t.name_key=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, unitId);
            statement.setString(3, typeNameKey);
            try (var row = statement.executeQuery()) {
                return row.next() ? Optional.of(map(row)) : Optional.empty();
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public CheckElement create(long clientId, long unitId, CategoryTypeAssignment assignment, DefaultQuantity defaultQuantity, String actor) {
        String sql = "INSERT INTO check_element(unit_under_test_id,categorized_check_element_type_id,category_id,default_quantity,created_by,updated_by) "
                + "SELECT u.id,?,u.category_id,?,?,? FROM unit_under_test u JOIN check_schema s ON s.id=u.check_schema_id "
                + "WHERE s.client_id=? AND u.id=? RETURNING id";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, assignment.id());
            setDefaultQuantity(statement, 2, defaultQuantity);
            statement.setString(3, actor);
            statement.setString(4, actor);
            statement.setLong(5, clientId);
            statement.setLong(6, unitId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new NotFoundException(ErrorCodes.UNIT_UNDER_TEST_NOT_FOUND);
                return findById(connection, clientId, unitId, row.getLong("id"));
            }
        } catch (SQLException failure) {
            throw mapConstraintFailure(failure);
        }
    }

    @Override
    public CheckElement changeDefaultQuantity(long clientId, CheckElement current, DefaultQuantity defaultQuantity, String actor, long expectedVersion) {
        String sql = "UPDATE check_element e SET default_quantity=?,updated_by=?,updated_at=now(),version=e.version+1,auto_created=false "
                + "FROM unit_under_test u,check_schema s WHERE u.id=e.unit_under_test_id AND s.id=u.check_schema_id "
                + "AND s.client_id=? AND e.id=? AND e.version=? RETURNING e.unit_under_test_id";
        try (var connection = dataSource.dataSource().getConnection()) {
            try (var statement = connection.prepareStatement(sql)) {
                setDefaultQuantity(statement, 1, defaultQuantity);
                statement.setString(2, actor);
                statement.setLong(3, clientId);
                statement.setLong(4, current.id());
                statement.setLong(5, expectedVersion);
                try (var row = statement.executeQuery()) {
                    if (row.next()) {
                        long unitId = row.getLong("unit_under_test_id");
                        row.close();
                        return findById(connection, clientId, unitId, current.id());
                    }
                }
            }
            if (!exists(connection, clientId, current.id())) throw new NotFoundException(ErrorCodes.CHECK_ELEMENT_NOT_FOUND);
            throw new VersionConflictException();
        } catch (SQLException failure) {
            throw mapConstraintFailure(failure);
        }
    }

    @Override
    public void delete(long clientId, long checkElementId) {
        String sql = "DELETE FROM check_element e USING unit_under_test u,check_schema s "
                + "WHERE u.id=e.unit_under_test_id AND s.id=u.check_schema_id AND s.client_id=? AND e.id=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, checkElementId);
            if (statement.executeUpdate() == 0) throw new NotFoundException(ErrorCodes.CHECK_ELEMENT_NOT_FOUND);
        } catch (SQLException failure) {
            throw mapConstraintFailure(failure);
        }
    }

    private static CheckElement findById(Connection connection, long clientId, long unitId, long id) throws SQLException {
        String sql = SELECT + "WHERE s.client_id=? AND e.unit_under_test_id=? AND e.id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, unitId);
            statement.setLong(3, id);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new NotFoundException(ErrorCodes.CHECK_ELEMENT_NOT_FOUND);
                return map(row);
            }
        }
    }

    private static boolean exists(Connection connection, long clientId, long id) throws SQLException {
        String sql = "SELECT 1 FROM check_element e JOIN unit_under_test u ON u.id=e.unit_under_test_id "
                + "JOIN check_schema s ON s.id=u.check_schema_id WHERE s.client_id=? AND e.id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, id);
            try (var row = statement.executeQuery()) { return row.next(); }
        }
    }

    private static CheckElement map(java.sql.ResultSet row) throws SQLException {
        DefaultQuantity defaultQuantity = DefaultQuantity.rehydrate(row.getBigDecimal("default_quantity"));
        return new CheckElement(row.getLong("id"), CheckElementTypeName.rehydrate(row.getString("name"), row.getString("name_key")),
                row.getString("unit"), defaultQuantity, row.getLong("version"));
    }

    private static void setDefaultQuantity(java.sql.PreparedStatement statement, int index, DefaultQuantity defaultQuantity) throws SQLException {
        if (defaultQuantity.value() == null) statement.setNull(index, Types.NUMERIC);
        else statement.setBigDecimal(index, defaultQuantity.value());
    }

    private static RuntimeException mapConstraintFailure(SQLException failure) {
        if ("23505".equals(failure.getSQLState())) return new CheckElementAlreadyExistsException();
        if ("23514".equals(failure.getSQLState())) {
            return new ValidationException(List.of(new FieldError("defaultQuantity", ErrorCodes.DEFAULT_QUANTITY_OUT_OF_RANGE,
                    Map.of("min", DefaultQuantity.MIN, "max", DefaultQuantity.MAX, "maxDecimals", DefaultQuantity.MAX_DECIMALS))));
        }
        if ("23503".equals(failure.getSQLState())) {
            String constraint = failure instanceof PSQLException postgres && postgres.getServerErrorMessage() != null
                    ? postgres.getServerErrorMessage().getConstraint() : null;
            if ("fk_check_element_cct_category".equals(constraint)) {
                return new ValidationException(List.of(new FieldError("checkElementType", ErrorCodes.CHECK_ELEMENT_TYPE_UNKNOWN)));
            }
            if ("fk_check_element_unit_category".equals(constraint)) return new NotFoundException(ErrorCodes.UNIT_UNDER_TEST_NOT_FOUND);
        }
        return persistenceFailure(failure);
    }

    private static RuntimeException persistenceFailure(SQLException failure) {
        return new IllegalStateException("Check element persistence failed", failure);
    }
}
