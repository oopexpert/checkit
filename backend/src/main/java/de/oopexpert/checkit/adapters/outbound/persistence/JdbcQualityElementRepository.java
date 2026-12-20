package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.QualityElementRepositoryPort;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.schema.CategoryTypeUnknownException;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.profile.QualityElement;
import de.oopexpert.checkit.domain.profile.QualityElementAlreadyExistsException;
import de.oopexpert.checkit.domain.profile.QualityElementMatrix;
import de.oopexpert.checkit.domain.profile.QualityElementNotFoundException;
import de.oopexpert.checkit.domain.profile.QualityElementTypeUnknownException;
import de.oopexpert.checkit.domain.profile.QualityElementTypeName;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.postgresql.util.PSQLException;

@Injectable(profiles = "prod")
public class JdbcQualityElementRepository extends QualityElementRepositoryPort {
    private final DataSourcePort dataSource;

    public JdbcQualityElementRepository(DataSourcePort dataSource) { this.dataSource = dataSource; }

    @Override
    public QualityElementMatrix readMatrix(long clientId, long profileId) {
        try (var connection = dataSource.dataSource().getConnection()) {
            return readMatrix(connection, clientId, profileId);
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public QualityElement create(long clientId, long profileId, QualityElementTypeName qualityElementType,
            String categoryName, String checkElementTypeName, String actor) {
        try (var connection = dataSource.dataSource().getConnection()) {
            AssignmentRef assignment = resolveAssignment(connection, clientId, profileId, CategoryName.lookupKey(categoryName),
                    CheckElementTypeName.lookupKey(checkElementTypeName));
            QualityElementTypeRef type = resolveQualityElementType(connection, clientId, profileId, qualityElementType.key());
            return insert(connection, clientId, profileId, assignment, type, actor);
        } catch (SQLException failure) {
            throw mapCreateFailure(failure);
        }
    }

    @Override
    public void delete(long clientId, long profileId, String categoryName, String checkElementTypeName,
            QualityElementTypeName qualityElementType) {
        String sql = "DELETE FROM quality_element q USING check_schema s, check_profile p, categorized_check_element_type a, "
                + "category c, check_element_type t, quality_element_type qt "
                + "WHERE q.check_schema_id=s.id AND s.client_id=? AND q.check_profile_id=p.id AND p.id=? "
                + "AND a.id=q.categorized_check_element_type_id AND a.check_schema_id=s.id "
                + "AND c.id=a.category_id AND c.check_schema_id=s.id AND c.name_key=? "
                + "AND t.id=a.check_element_type_id AND t.check_schema_id=s.id AND t.name_key=? "
                + "AND qt.id=q.quality_element_type_id AND qt.check_profile_id=p.id AND qt.name_key=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            statement.setString(3, CategoryName.lookupKey(categoryName));
            statement.setString(4, CheckElementTypeName.lookupKey(checkElementTypeName));
            statement.setString(5, qualityElementType.key());
            if (statement.executeUpdate() == 0) throw new QualityElementNotFoundException();
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public long countByProfile(long clientId, long profileId) {
        String sql = "SELECT count(*) FROM quality_element q JOIN check_schema s ON s.id=q.check_schema_id "
                + "WHERE s.client_id=? AND q.check_profile_id=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var row = statement.executeQuery()) { row.next(); return row.getLong(1); }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public List<QualityElement> findAllByProfile(long clientId, long profileId) {
        String sql = "SELECT c.name AS category, t.name AS check_element_type, qt.name AS quality_element_type, "
                + "q.created_at, q.created_by FROM quality_element q JOIN check_schema s ON s.id=q.check_schema_id "
                + "JOIN check_profile p ON p.id=q.check_profile_id AND p.check_schema_id=s.id "
                + "JOIN categorized_check_element_type a ON a.id=q.categorized_check_element_type_id AND a.check_schema_id=s.id "
                + "JOIN category c ON c.id=a.category_id AND c.check_schema_id=s.id "
                + "JOIN check_element_type t ON t.id=a.check_element_type_id AND t.check_schema_id=s.id "
                + "JOIN quality_element_type qt ON qt.id=q.quality_element_type_id AND qt.check_profile_id=p.id "
                + "WHERE s.client_id=? AND p.id=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var rows = statement.executeQuery()) {
                List<QualityElement> result = new ArrayList<>();
                while (rows.next()) result.add(new QualityElement(rows.getString("category"),
                        rows.getString("check_element_type"), rows.getString("quality_element_type"),
                        rows.getObject("created_at", OffsetDateTime.class), rows.getString("created_by")));
                return List.copyOf(result);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    private static QualityElementMatrix readMatrix(Connection connection, long clientId, long profileId) throws SQLException {
        String sql = "SELECT p.name AS profile_name, allqt.name AS quality_element_type, c.name AS category, "
                + "t.name AS check_element_type, t.name_key AS check_element_type_key, t.unit, q.id AS quality_element_id "
                + "FROM check_profile p JOIN check_schema s ON s.id=p.check_schema_id "
                + "LEFT JOIN quality_element_type allqt ON allqt.check_profile_id=p.id AND allqt.check_schema_id=s.id "
                + "LEFT JOIN category c ON c.check_schema_id=s.id "
                + "LEFT JOIN categorized_check_element_type a ON a.category_id=c.id AND a.check_schema_id=s.id "
                + "LEFT JOIN check_element_type t ON t.id=a.check_element_type_id AND t.check_schema_id=s.id "
                + "LEFT JOIN quality_element q ON q.categorized_check_element_type_id=a.id AND q.check_profile_id=p.id "
                + "AND q.quality_element_type_id=allqt.id "
                + "WHERE s.client_id=? AND p.id=?";
        return readMatrixRows(connection, sql, clientId, profileId);
    }

    private static QualityElementMatrix readMatrixRows(Connection connection, String sql, long clientId, long profileId)
            throws SQLException {
        Map<String, MatrixCategory> result = new LinkedHashMap<>();
        List<String> qualityElementTypes = new ArrayList<>();
        String profileName = null;
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var rows = statement.executeQuery()) {
                while (rows.next()) {
                    profileName = rows.getString("profile_name");
                    String qualityElementType = rows.getString("quality_element_type");
                    if (qualityElementType != null && !qualityElementTypes.contains(qualityElementType)) {
                        qualityElementTypes.add(qualityElementType);
                    }
                    String categoryName = rows.getString("category");
                    if (categoryName == null) continue;
                    MatrixCategory category = result.computeIfAbsent(categoryName, MatrixCategory::new);
                    String typeName = rows.getString("check_element_type");
                    if (typeName == null) continue;
                    String typeKey = rows.getString("check_element_type_key");
                    MatrixRow row = category.rows.get(typeKey);
                    if (row == null) {
                        row = new MatrixRow(typeName, rows.getString("unit"));
                        category.rows.put(typeKey, row);
                    }
                    if (rows.getObject("quality_element_id") != null) row.selected.add(qualityElementType);
                }
            }
        }
        if (profileName == null) throw new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND);
        return new QualityElementMatrix(profileName, qualityElementTypes,
                result.values().stream().map(MatrixCategory::toDomain).toList());
    }

    private static AssignmentRef resolveAssignment(Connection connection, long clientId, long profileId, String categoryNameKey,
            String checkElementTypeNameKey) throws SQLException {
        String sql = "SELECT a.id,c.name AS category,t.name AS check_element_type FROM categorized_check_element_type a JOIN check_schema s ON s.id=a.check_schema_id "
                + "JOIN check_profile p ON p.check_schema_id=s.id JOIN category c ON c.id=a.category_id AND c.check_schema_id=s.id "
                + "JOIN check_element_type t ON t.id=a.check_element_type_id AND t.check_schema_id=s.id "
                + "WHERE s.client_id=? AND p.id=? AND c.name_key=? AND t.name_key=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            statement.setString(3, categoryNameKey);
            statement.setString(4, checkElementTypeNameKey);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new CategoryTypeUnknownException();
                return new AssignmentRef(row.getLong("id"), row.getString("category"), row.getString("check_element_type"));
            }
        }
    }

    private static QualityElementTypeRef resolveQualityElementType(Connection connection, long clientId, long profileId, String nameKey)
            throws SQLException {
        String sql = "SELECT q.id,q.name FROM quality_element_type q JOIN check_schema s ON s.id=q.check_schema_id "
                + "WHERE s.client_id=? AND q.check_profile_id=? AND q.name_key=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            statement.setString(3, nameKey);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new QualityElementTypeUnknownException();
                return new QualityElementTypeRef(row.getLong("id"), row.getString("name"));
            }
        }
    }

    private static QualityElement insert(Connection connection, long clientId, long profileId, AssignmentRef assignment,
            QualityElementTypeRef type, String actor) throws SQLException {
        String sql = "INSERT INTO quality_element(check_schema_id,check_profile_id,quality_element_type_id,"
                + "categorized_check_element_type_id,created_by) SELECT p.check_schema_id,p.id,?,?,? FROM check_profile p "
                + "JOIN check_schema s ON s.id=p.check_schema_id WHERE s.client_id=? AND p.id=? "
                + "RETURNING created_at,created_by";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, type.id());
            statement.setLong(2, assignment.id());
            statement.setString(3, actor);
            statement.setLong(4, clientId);
            statement.setLong(5, profileId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND);
                return new QualityElement(assignment.category(), assignment.checkElementType(), type.name(),
                        row.getObject("created_at", OffsetDateTime.class), row.getString("created_by"));
            }
        }
    }

    static RuntimeException mapCreateFailure(SQLException failure) {
        if ("23505".equals(failure.getSQLState())) return new QualityElementAlreadyExistsException();
        if ("23503".equals(failure.getSQLState())) {
            String constraint = failure instanceof PSQLException postgres && postgres.getServerErrorMessage() != null
                    ? postgres.getServerErrorMessage().getConstraint() : null;
            if ("fk_quality_element_cct_schema".equals(constraint)) return new CategoryTypeUnknownException();
            if ("fk_quality_element_type_profile".equals(constraint)) return new QualityElementTypeUnknownException();
            if ("fk_quality_element_profile_schema".equals(constraint)) return new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND);
        }
        return persistenceFailure(failure);
    }

    private static RuntimeException persistenceFailure(SQLException failure) {
        return new IllegalStateException("Quality element persistence failed", failure);
    }

    private static final class MatrixCategory {
        private final String name;
        private final Map<String, MatrixRow> rows = new LinkedHashMap<>();
        private MatrixCategory(String name) { this.name = name; }
        private QualityElementMatrix.Category toDomain() {
            return new QualityElementMatrix.Category(name, rows.values().stream().map(MatrixRow::toDomain).toList());
        }
    }

    private record AssignmentRef(long id, String category, String checkElementType) { }
    private record QualityElementTypeRef(long id, String name) { }

    private static final class MatrixRow {
        private final String name;
        private final String unit;
        private final List<String> selected = new ArrayList<>();
        private MatrixRow(String name, String unit) { this.name = name; this.unit = unit; }
        private QualityElementMatrix.Row toDomain() { return new QualityElementMatrix.Row(name, unit, selected); }
    }
}
