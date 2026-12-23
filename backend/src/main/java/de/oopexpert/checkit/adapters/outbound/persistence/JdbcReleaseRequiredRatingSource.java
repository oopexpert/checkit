package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.ReleaseRequiredRatingSourcePort;
import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Injectable(profiles = "prod")
public class JdbcReleaseRequiredRatingSource extends ReleaseRequiredRatingSourcePort {
    private static final String TARGET = "WITH target AS (SELECT cr.profile_release_id,cr.schema_release_id "
            + "FROM check_record cr JOIN profile_release pr ON pr.id=cr.profile_release_id "
            + "WHERE cr.client_id=? AND cr.public_id=? AND (?::varchar IS NULL OR cr.created_by=?)) ";
    private final DataSourcePort source;

    public JdbcReleaseRequiredRatingSource(DataSourcePort source) { this.source = source; }

    @Override
    public RequiredRatingSource load(long clientId, UUID checkId, String owner) {
        try {
            return Transactions.runReadOnly(source, connection -> {
                return new RequiredRatingSource(units(connection, clientId, checkId, owner), assignments(connection, clientId, checkId, owner),
                        qualityElements(connection, clientId, checkId, owner), checkElements(connection, clientId, checkId, owner));
            });
        } catch (SQLException failure) {
            throw new IllegalStateException("Release rating source read failed", failure);
        }
    }

    private static List<RequiredRatingSource.Unit> units(Connection connection, long clientId, UUID checkId, String owner) throws SQLException {
        String sql = TARGET + "SELECT u.name,c.name AS category FROM target x "
                + "JOIN release_unit_under_test u ON u.schema_release_id=x.schema_release_id "
                + "JOIN release_category c ON c.id=u.category_id AND c.schema_release_id=x.schema_release_id";
        try (var statement = connection.prepareStatement(sql)) {
            bind(statement, clientId, checkId, owner);
            try (var rows = statement.executeQuery()) {
                List<RequiredRatingSource.Unit> result = new ArrayList<>();
                while (rows.next()) result.add(new RequiredRatingSource.Unit(rows.getString("name"), rows.getString("category")));
                return List.copyOf(result);
            }
        }
    }

    private static List<RequiredRatingSource.Assignment> assignments(Connection connection, long clientId, UUID checkId, String owner)
            throws SQLException {
        String sql = TARGET + "SELECT c.name AS category,t.name AS check_element_type,t.unit,a.level FROM target x "
                + "JOIN release_categorized_check_element_type a ON a.schema_release_id=x.schema_release_id "
                + "JOIN release_category c ON c.id=a.category_id AND c.schema_release_id=x.schema_release_id "
                + "JOIN release_check_element_type t ON t.id=a.check_element_type_id AND t.schema_release_id=x.schema_release_id";
        try (var statement = connection.prepareStatement(sql)) {
            bind(statement, clientId, checkId, owner);
            try (var rows = statement.executeQuery()) {
                List<RequiredRatingSource.Assignment> result = new ArrayList<>();
                while (rows.next()) result.add(new RequiredRatingSource.Assignment(rows.getString("category"),
                        rows.getString("check_element_type"), rows.getString("unit"), rows.getInt("level")));
                return List.copyOf(result);
            }
        }
    }

    private static List<RequiredRatingSource.QualityElement> qualityElements(Connection connection, long clientId, UUID checkId, String owner)
            throws SQLException {
        String sql = TARGET + "SELECT c.name AS category,t.name AS check_element_type,qt.name AS quality_element_type FROM target x "
                + "JOIN release_quality_element q ON q.profile_release_id=x.profile_release_id AND q.schema_release_id=x.schema_release_id "
                + "JOIN release_categorized_check_element_type a ON a.id=q.categorized_check_element_type_id "
                + "AND a.schema_release_id=x.schema_release_id "
                + "JOIN release_category c ON c.id=a.category_id AND c.schema_release_id=x.schema_release_id "
                + "JOIN release_check_element_type t ON t.id=a.check_element_type_id AND t.schema_release_id=x.schema_release_id "
                + "JOIN release_quality_element_type qt ON qt.id=q.quality_element_type_id AND qt.profile_release_id=x.profile_release_id";
        try (var statement = connection.prepareStatement(sql)) {
            bind(statement, clientId, checkId, owner);
            try (var rows = statement.executeQuery()) {
                List<RequiredRatingSource.QualityElement> result = new ArrayList<>();
                while (rows.next()) result.add(new RequiredRatingSource.QualityElement(rows.getString("category"),
                        rows.getString("check_element_type"), rows.getString("quality_element_type")));
                return List.copyOf(result);
            }
        }
    }

    /**
     * Default quantities come from the current draft, not from the frozen copy: inspectors follow them up implicitly.
     * The frozen value is only the fallback when the draft check element does not exist (any more). A NULL in the
     * draft is a deliberately cleared quantity and no reason to fall back. The draft row is matched through the
     * origin of the frozen unit and assignment, so a deleted or re-created unit or assignment never matches.
     */
    private static List<RequiredRatingSource.CheckElement> checkElements(Connection connection, long clientId, UUID checkId, String owner)
            throws SQLException {
        String sql = TARGET + "SELECT u.name AS unit_under_test,t.name AS check_element_type,"
                + "CASE WHEN d.id IS NULL THEN e.default_quantity ELSE d.default_quantity END AS default_quantity FROM target x "
                + "JOIN release_unit_under_test u ON u.schema_release_id=x.schema_release_id "
                + "JOIN release_categorized_check_element_type a ON a.schema_release_id=x.schema_release_id AND a.category_id=u.category_id "
                + "JOIN release_check_element_type t ON t.id=a.check_element_type_id AND t.schema_release_id=x.schema_release_id "
                + "LEFT JOIN release_check_element e ON e.schema_release_id=x.schema_release_id "
                + "AND e.unit_under_test_id=u.id AND e.categorized_check_element_type_id=a.id "
                + "LEFT JOIN (check_element d JOIN unit_under_test du ON du.id=d.unit_under_test_id "
                + "JOIN check_schema ds ON ds.id=du.check_schema_id AND ds.client_id=?) "
                + "ON d.unit_under_test_id=u.origin_id AND d.categorized_check_element_type_id=a.origin_id "
                + "WHERE e.id IS NOT NULL OR d.id IS NOT NULL";
        try (var statement = connection.prepareStatement(sql)) {
            bind(statement, clientId, checkId, owner);
            statement.setLong(5, clientId);
            try (var rows = statement.executeQuery()) {
                List<RequiredRatingSource.CheckElement> result = new ArrayList<>();
                while (rows.next()) result.add(new RequiredRatingSource.CheckElement(rows.getString("unit_under_test"),
                        rows.getString("check_element_type"), rows.getBigDecimal("default_quantity")));
                return List.copyOf(result);
            }
        }
    }

    private static void bind(java.sql.PreparedStatement statement, long clientId, UUID checkId, String owner) throws SQLException {
        statement.setLong(1, clientId);
        statement.setObject(2, checkId);
        statement.setString(3, owner);
        statement.setString(4, owner);
    }
}
