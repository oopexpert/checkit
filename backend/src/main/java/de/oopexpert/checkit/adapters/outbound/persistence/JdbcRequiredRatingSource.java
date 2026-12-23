package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.RequiredRatingSourcePort;
import de.oopexpert.checkit.domain.check.RequiredRatingSource;
import de.oopexpert.oopdi.annotation.Injectable;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

@Injectable(profiles = "prod")
public class JdbcRequiredRatingSource extends RequiredRatingSourcePort {
    private final DataSourcePort source;

    public JdbcRequiredRatingSource(DataSourcePort source) { this.source = source; }

    @Override
    public RequiredRatingSource load(long clientId, long profileId) {
        try {
            return Transactions.runReadOnly(source, connection -> new RequiredRatingSource(
                    units(connection, clientId), assignments(connection, clientId),
                    qualityElements(connection, clientId, profileId), checkElements(connection, clientId)));
        } catch (SQLException failure) {
            throw new IllegalStateException("Required rating source read failed", failure);
        }
    }

    private static List<RequiredRatingSource.Unit> units(Connection connection, long clientId) throws SQLException {
        String sql = "SELECT u.name, c.name AS category FROM unit_under_test u "
                + "JOIN check_schema s ON s.id=u.check_schema_id "
                + "JOIN category c ON c.id=u.category_id AND c.check_schema_id=s.id WHERE s.client_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var rows = statement.executeQuery()) {
                List<RequiredRatingSource.Unit> result = new ArrayList<>();
                while (rows.next()) result.add(new RequiredRatingSource.Unit(rows.getString("name"), rows.getString("category")));
                return List.copyOf(result);
            }
        }
    }

    private static List<RequiredRatingSource.Assignment> assignments(Connection connection, long clientId) throws SQLException {
        String sql = "SELECT c.name AS category, t.name AS check_element_type, t.unit, a.level FROM categorized_check_element_type a "
                + "JOIN check_schema s ON s.id=a.check_schema_id "
                + "JOIN category c ON c.id=a.category_id AND c.check_schema_id=s.id "
                + "JOIN check_element_type t ON t.id=a.check_element_type_id AND t.check_schema_id=s.id WHERE s.client_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var rows = statement.executeQuery()) {
                List<RequiredRatingSource.Assignment> result = new ArrayList<>();
                while (rows.next()) result.add(new RequiredRatingSource.Assignment(rows.getString("category"),
                        rows.getString("check_element_type"), rows.getString("unit"), rows.getInt("level")));
                return List.copyOf(result);
            }
        }
    }

    private static List<RequiredRatingSource.QualityElement> qualityElements(Connection connection, long clientId, long profileId)
            throws SQLException {
        String sql = "SELECT c.name AS category, t.name AS check_element_type, qt.name AS quality_element_type "
                + "FROM quality_element q JOIN check_schema s ON s.id=q.check_schema_id "
                + "JOIN check_profile p ON p.id=q.check_profile_id AND p.check_schema_id=s.id "
                + "JOIN categorized_check_element_type a ON a.id=q.categorized_check_element_type_id AND a.check_schema_id=s.id "
                + "JOIN category c ON c.id=a.category_id AND c.check_schema_id=s.id "
                + "JOIN check_element_type t ON t.id=a.check_element_type_id AND t.check_schema_id=s.id "
                + "JOIN quality_element_type qt ON qt.id=q.quality_element_type_id AND qt.check_profile_id=p.id "
                + "WHERE s.client_id=? AND p.id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var rows = statement.executeQuery()) {
                List<RequiredRatingSource.QualityElement> result = new ArrayList<>();
                while (rows.next()) result.add(new RequiredRatingSource.QualityElement(rows.getString("category"),
                        rows.getString("check_element_type"), rows.getString("quality_element_type")));
                return List.copyOf(result);
            }
        }
    }

    private static List<RequiredRatingSource.CheckElement> checkElements(Connection connection, long clientId) throws SQLException {
        String sql = "SELECT u.name AS unit_under_test, t.name AS check_element_type, e.default_quantity FROM check_element e "
                + "JOIN unit_under_test u ON u.id=e.unit_under_test_id "
                + "JOIN check_schema s ON s.id=u.check_schema_id "
                + "JOIN categorized_check_element_type a ON a.id=e.categorized_check_element_type_id AND a.category_id=e.category_id "
                + "JOIN check_element_type t ON t.id=a.check_element_type_id AND t.check_schema_id=s.id WHERE s.client_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var rows = statement.executeQuery()) {
                List<RequiredRatingSource.CheckElement> result = new ArrayList<>();
                while (rows.next()) {
                    BigDecimal defaultQuantity = rows.getBigDecimal("default_quantity");
                    result.add(new RequiredRatingSource.CheckElement(rows.getString("unit_under_test"),
                            rows.getString("check_element_type"), defaultQuantity));
                }
                return List.copyOf(result);
            }
        }
    }
}
