package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.CategoryRepositoryPort;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.domain.Category;
import de.oopexpert.checkit.domain.CategoryAlreadyExistsException;
import de.oopexpert.checkit.domain.CategoryName;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.VersionConflictException;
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
                if (!row.next()) throw new de.oopexpert.checkit.domain.NotFoundException("CLIENT_NOT_FOUND");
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
                try (var row = exists.executeQuery()) { if (!row.next()) throw new NotFoundException("CATEGORY_NOT_FOUND"); }
            }
            throw new VersionConflictException();
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState())) throw new CategoryAlreadyExistsException();
            throw persistenceFailure(failure);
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
