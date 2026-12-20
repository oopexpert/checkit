package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.CategoryRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.schema.Category;
import de.oopexpert.checkit.domain.schema.CategoryAlreadyExistsException;
import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Injectable(profiles = "prod")
public class JdbcCategoryRepository extends CategoryRepositoryPort {
    private final DataSourcePort dataSource;

    public JdbcCategoryRepository(DataSourcePort dataSource) { this.dataSource = dataSource; }

    @Override
    public Category create(long clientId, CategoryName name, String actor) {
        String sql = "INSERT INTO category (check_schema_id, name, name_key, created_by, updated_by) "
                + "SELECT id, ?, ?, ?, ? FROM check_schema WHERE client_id = ? "
                + "RETURNING id, name, name_key, version";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setString(1, name.value());
            statement.setString(2, name.key());
            statement.setString(3, actor);
            statement.setString(4, actor);
            statement.setLong(5, clientId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new de.oopexpert.checkit.domain.shared.NotFoundException(ErrorCodes.CLIENT_NOT_FOUND);
                return map(row);
            }
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new CategoryAlreadyExistsException();
            throw persistenceFailure(failure);
        }
    }

    @Override
    public List<Category> findAllByClient(long clientId) {
        String sql = "SELECT c.id, c.name, c.name_key, c.version FROM category c "
                + "JOIN check_schema s ON s.id = c.check_schema_id WHERE s.client_id = ?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var rows = statement.executeQuery()) {
                List<Category> result = new ArrayList<>();
                while (rows.next()) result.add(map(rows));
                return List.copyOf(result);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Optional<Category> findByNameKey(long clientId, String nameKey) {
        String sql = "SELECT c.id, c.name, c.name_key, c.version FROM category c "
                + "JOIN check_schema s ON s.id = c.check_schema_id WHERE s.client_id = ? AND c.name_key = ?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setString(2, nameKey);
            try (var row = statement.executeQuery()) {
                return row.next() ? Optional.of(map(row)) : Optional.empty();
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Category rename(long clientId, long categoryId, CategoryName name, String actor, long expectedVersion) {
        String sql = "UPDATE category c SET name = ?, name_key = ?, updated_by = ?, updated_at = now(), version = c.version + 1 "
                + "FROM check_schema s WHERE c.check_schema_id = s.id AND s.client_id = ? AND c.id = ? AND c.version = ? "
                + "RETURNING c.id, c.name, c.name_key, c.version";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setString(1, name.value()); statement.setString(2, name.key()); statement.setString(3, actor);
            statement.setLong(4, clientId); statement.setLong(5, categoryId); statement.setLong(6, expectedVersion);
            try (var row = statement.executeQuery()) {
                if (row.next()) return map(row);
            }
            try (var exists = connection.prepareStatement("SELECT 1 FROM category c JOIN check_schema s ON s.id = c.check_schema_id WHERE s.client_id = ? AND c.id = ?")) {
                exists.setLong(1, clientId); exists.setLong(2, categoryId);
                try (var row = exists.executeQuery()) { if (!row.next()) throw new NotFoundException(ErrorCodes.CATEGORY_NOT_FOUND); }
            }
            throw new VersionConflictException();
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new CategoryAlreadyExistsException();
            throw persistenceFailure(failure);
        }
    }

    @Override
    public void deleteWithAssignments(long clientId, long categoryId) {
        try {
            Transactions.run(dataSource, connection -> {
                if (lockCategory(connection, clientId, categoryId) == 0) throw new NotFoundException(ErrorCodes.CATEGORY_NOT_FOUND);
                deleteAssignments(connection, clientId, categoryId);
                if (deleteCategory(connection, clientId, categoryId) == 0) throw new NotFoundException(ErrorCodes.CATEGORY_NOT_FOUND);
                return null;
            });
        } catch (SQLException failure) {
            throw removalFailure(failure);
        }
    }

    static RuntimeException removalFailure(SQLException failure) {
        return Transactions.removalFailure(failure);
    }

    @Override
    public List<String> findUnitNamesUsing(long clientId, long categoryId) {
        String sql = "SELECT u.name FROM unit_under_test u JOIN check_schema s ON s.id=u.check_schema_id "
                + "WHERE s.client_id=? AND u.category_id=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, categoryId);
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
    public List<String> findProfileNamesUsing(long clientId, long categoryId) {
        String sql = "SELECT DISTINCT p.name FROM quality_element q "
                + "JOIN categorized_check_element_type a ON a.id=q.categorized_check_element_type_id "
                + "JOIN check_profile p ON p.id=q.check_profile_id "
                + "JOIN check_schema s ON s.id=p.check_schema_id WHERE s.client_id=? AND a.category_id=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, categoryId);
            try (var rows = statement.executeQuery()) {
                List<String> names = new ArrayList<>();
                while (rows.next()) names.add(rows.getString("name"));
                return List.copyOf(names);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    static int lockCategory(java.sql.Connection connection, long clientId, long categoryId) throws SQLException {
        String sql = "SELECT c.id FROM category c JOIN check_schema s ON s.id=c.check_schema_id "
                + "WHERE s.client_id=? AND c.id=? FOR UPDATE OF c";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, categoryId);
            try (var row = statement.executeQuery()) { return row.next() ? 1 : 0; }
        }
    }

    static int deleteAssignments(java.sql.Connection connection, long clientId, long categoryId) throws SQLException {
        String sql = "DELETE FROM categorized_check_element_type a USING check_schema s "
                + "WHERE a.check_schema_id=s.id AND s.client_id=? AND a.category_id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, categoryId);
            return statement.executeUpdate();
        }
    }

    static int deleteCategory(java.sql.Connection connection, long clientId, long categoryId) throws SQLException {
        String sql = "DELETE FROM category c USING check_schema s "
                + "WHERE c.check_schema_id=s.id AND s.client_id=? AND c.id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, categoryId);
            return statement.executeUpdate();
        }
    }

    private static Category map(java.sql.ResultSet row) throws SQLException {
        return new Category(row.getLong("id"), CategoryName.rehydrate(row.getString("name"), row.getString("name_key")),
                row.getLong("version"));
    }

    private static RuntimeException persistenceFailure(SQLException failure) {
        return new IllegalStateException("Category persistence failed", failure);
    }
}
