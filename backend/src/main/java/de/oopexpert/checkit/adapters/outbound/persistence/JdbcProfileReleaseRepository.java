package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.ProfileReleaseRepositoryPort;
import de.oopexpert.checkit.domain.ContentDigest;
import de.oopexpert.checkit.domain.ChangeToken;
import de.oopexpert.checkit.domain.DraftChangedException;
import de.oopexpert.checkit.domain.FieldError;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.NothingToReleaseException;
import de.oopexpert.checkit.domain.ProfileContent;
import de.oopexpert.checkit.domain.ProfileRelease;
import de.oopexpert.checkit.domain.ProfileReleaseStatus;
import de.oopexpert.checkit.domain.ReleaseConflictException;
import de.oopexpert.checkit.domain.SchemaContent;
import de.oopexpert.checkit.domain.ValidationException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Injectable(profiles = "prod")
public class JdbcProfileReleaseRepository extends ProfileReleaseRepositoryPort {
    private final DataSourcePort dataSource;

    public JdbcProfileReleaseRepository(DataSourcePort dataSource) { this.dataSource = dataSource; }

    @Override
    public ProfileReleaseStatus status(long clientId, long profileId) {
        try {
            return Transactions.runReadOnly(dataSource, connection -> status(connection, clientId, profileId));
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public ProfileRelease freeze(long clientId, long profileId, String actor, String changeToken) {
        try {
            return Transactions.runSnapshot(dataSource, connection -> freeze(connection, clientId, profileId, actor, changeToken));
        } catch (SQLException failure) {
            if ("23505".equals(failure.getSQLState()) || "40001".equals(failure.getSQLState())) {
                throw new ReleaseConflictException();
            }
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Optional<ProfileRelease> findCurrent(long clientId, long profileId) {
        String sql = "SELECT p.id,r.release_number,r.released_at,r.released_by FROM check_profile p "
                + "JOIN check_schema s ON s.id=p.check_schema_id LEFT JOIN LATERAL (SELECT r.release_number,r.released_at,r.released_by "
                + "FROM profile_release r WHERE r.check_schema_id=p.check_schema_id AND r.origin_profile_id=p.id "
                + "ORDER BY r.release_number DESC LIMIT 1) r ON true WHERE s.client_id=? AND p.id=?";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new NotFoundException("PROFILE_NOT_FOUND");
                return row.getObject("release_number") == null ? Optional.empty() : Optional.of(mapRelease(row));
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public Map<Long, Integer> findCurrentNumbers(long clientId) {
        String sql = "SELECT DISTINCT ON (r.origin_profile_id) r.origin_profile_id,r.release_number FROM profile_release r "
                + "JOIN check_schema s ON s.id=r.check_schema_id JOIN check_profile p ON p.id=r.origin_profile_id "
                + "AND p.check_schema_id=s.id AND r.check_schema_id=p.check_schema_id "
                + "WHERE s.client_id=? "
                + "ORDER BY r.origin_profile_id,r.release_number DESC";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var rows = statement.executeQuery()) {
                Map<Long, Integer> result = new HashMap<>();
                while (rows.next()) result.put(rows.getLong("origin_profile_id"), rows.getInt("release_number"));
                return Map.copyOf(result);
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    private static ProfileReleaseStatus status(Connection connection, long clientId, long profileId) throws SQLException {
        ProfileMetadata metadata = readProfileMetadata(connection, clientId, profileId);
        String schemaDigest = ContentDigest.of(readSchemaContent(connection, clientId, metadata.schemaId()));
        String profileDigest = ContentDigest.of(readProfileContent(connection, clientId, profileId));
        Optional<ReleaseState> current = findCurrentState(connection, clientId, profileId);
        boolean schemaChanged = current.isEmpty() || !schemaDigest.equals(current.get().schemaDigest());
        boolean profileChanged = current.isEmpty() || !profileDigest.equals(current.get().profileDigest())
                || !metadata.name().equals(current.get().name());
        String token = schemaChanged || profileChanged
                ? ChangeToken.of(schemaDigest, profileDigest, metadata.name()) : null;
        return new ProfileReleaseStatus(current.map(ReleaseState::release).orElse(null), schemaChanged, profileChanged, token);
    }

    private static ProfileRelease freeze(Connection connection, long clientId, long profileId, String actor, String changeToken)
            throws SQLException {
        JdbcCheckProfileRepository.lockProfile(connection, clientId, profileId);
        ProfileMetadata metadata = readProfileMetadata(connection, clientId, profileId);
        SchemaContent schema = readSchemaContent(connection, clientId, metadata.schemaId());
        ProfileContent profile = readProfileContent(connection, clientId, profileId);
        String schemaDigest = ContentDigest.of(schema);
        String profileDigest = ContentDigest.of(profile);
        Optional<ReleaseState> current = findCurrentState(connection, clientId, profileId);
        boolean schemaChanged = current.isEmpty() || !schemaDigest.equals(current.get().schemaDigest());
        boolean profileChanged = current.isEmpty() || !profileDigest.equals(current.get().profileDigest())
                || !metadata.name().equals(current.get().name());
        if (changeToken == null || changeToken.isBlank()) {
            throw new ValidationException(List.of(new FieldError("changeToken", "CHANGE_TOKEN_REQUIRED")));
        }
        if (!schemaChanged && !profileChanged) throw new NothingToReleaseException();
        // Gegenprobe: Entfernen dieser fachlichen Prüfung muss die Repository-IT wegen der Versionszeile rot machen.
        if (!ChangeToken.of(schemaDigest, profileDigest, metadata.name()).equals(changeToken)) {
            throw new DraftChangedException();
        }
        long schemaReleaseId = findOrCreateSchemaRelease(connection, clientId, metadata.schemaId(), actor, schemaDigest, schema);
        ProfileReleaseInsertion inserted = insertProfileRelease(connection, clientId, profileId, metadata,
                schemaReleaseId, actor, profileDigest);
        copyQualityElementTypes(connection, clientId, inserted.id(), profile);
        copyQualityElements(connection, clientId, inserted.id(), schemaReleaseId, profile);
        return inserted.release();
    }

    private static Optional<ReleaseState> findCurrentState(Connection connection, long clientId, long profileId) throws SQLException {
        String sql = "SELECT r.release_number,r.released_at,r.released_by,r.name,r.content_digest,sr.content_digest AS schema_digest "
                + "FROM profile_release r JOIN check_schema s ON s.id=r.check_schema_id "
                + "JOIN schema_release sr ON sr.id=r.schema_release_id AND sr.check_schema_id=r.check_schema_id "
                + "WHERE s.client_id=? AND r.origin_profile_id=? ORDER BY r.release_number DESC LIMIT 1";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) return Optional.empty();
                return Optional.of(new ReleaseState(mapRelease(row), row.getString("name"), row.getString("content_digest"),
                        row.getString("schema_digest")));
            }
        }
    }

    static boolean hasRelease(Connection connection, long clientId, long profileId) throws SQLException {
        String sql = "SELECT 1 FROM profile_release r JOIN check_schema s ON s.id=r.check_schema_id "
                + "JOIN check_profile p ON p.id=r.origin_profile_id AND p.check_schema_id=r.check_schema_id "
                + "WHERE s.client_id=? AND r.origin_profile_id=? LIMIT 1";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var row = statement.executeQuery()) { return row.next(); }
        }
    }

    static int deleteQualityElements(Connection connection, long clientId, long profileId) throws SQLException {
        return executeDelete(connection, "DELETE FROM release_quality_element q USING profile_release r, check_schema s "
                + "WHERE q.profile_release_id=r.id AND r.check_schema_id=s.id AND s.client_id=? "
                + "AND r.origin_profile_id=?", clientId, profileId);
    }

    static int deleteQualityElementTypes(Connection connection, long clientId, long profileId) throws SQLException {
        return executeDelete(connection, "DELETE FROM release_quality_element_type q USING profile_release r, check_schema s "
                + "WHERE q.profile_release_id=r.id AND r.check_schema_id=s.id AND s.client_id=? "
                + "AND r.origin_profile_id=?", clientId, profileId);
    }

    static int deleteQualityCopies(Connection connection, long clientId, long profileId) throws SQLException {
        int deleted = deleteQualityElements(connection, clientId, profileId);
        deleted += deleteQualityElementTypes(connection, clientId, profileId);
        return deleted;
    }

    static int deleteProfileReleases(Connection connection, long clientId, long profileId) throws SQLException {
        return executeDelete(connection, "DELETE FROM profile_release r USING check_schema s "
                + "WHERE r.check_schema_id=s.id AND s.client_id=? AND r.origin_profile_id=?", clientId, profileId);
    }

    static int deleteUnusedCheckElements(Connection connection, long clientId) throws SQLException {
        return deleteUnusedSchemaCopy(connection, "release_check_element", clientId);
    }

    static int deleteUnusedUnits(Connection connection, long clientId) throws SQLException {
        return deleteUnusedSchemaCopy(connection, "release_unit_under_test", clientId);
    }

    static int deleteUnusedAssignments(Connection connection, long clientId) throws SQLException {
        return deleteUnusedSchemaCopy(connection, "release_categorized_check_element_type", clientId);
    }

    static int deleteUnusedCategories(Connection connection, long clientId) throws SQLException {
        return deleteUnusedSchemaCopy(connection, "release_category", clientId);
    }

    static int deleteUnusedCheckElementTypes(Connection connection, long clientId) throws SQLException {
        return deleteUnusedSchemaCopy(connection, "release_check_element_type", clientId);
    }

    static int deleteUnusedSchemaReleases(Connection connection, long clientId) throws SQLException {
        String sql = "DELETE FROM schema_release r USING check_schema s WHERE r.check_schema_id=s.id AND s.client_id=? "
                + "AND NOT EXISTS (SELECT 1 FROM profile_release p WHERE p.schema_release_id=r.id)";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            return statement.executeUpdate();
        }
    }

    private static int deleteUnusedSchemaCopy(Connection connection, String table, long clientId) throws SQLException {
        String sql = "DELETE FROM " + table + " c USING schema_release r, check_schema s "
                + "WHERE c.schema_release_id=r.id AND r.check_schema_id=s.id AND s.client_id=? "
                + "AND NOT EXISTS (SELECT 1 FROM profile_release p WHERE p.schema_release_id=r.id)";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            return statement.executeUpdate();
        }
    }

    private static int executeDelete(Connection connection, String sql, long clientId, long profileId) throws SQLException {
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            return statement.executeUpdate();
        }
    }

    static int deleteClientQualityElements(Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM release_quality_element q USING profile_release r, check_schema s "
                + "WHERE q.profile_release_id=r.id AND r.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientQualityTypes(Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM release_quality_element_type q USING profile_release r, check_schema s "
                + "WHERE q.profile_release_id=r.id AND r.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientQualityElementTypes(Connection connection, long clientId) throws SQLException {
        int deleted = deleteClientQualityElements(connection, clientId);
        deleted += deleteClientQualityTypes(connection, clientId);
        return deleted;
    }

    static int deleteClientProfileReleases(Connection connection, long clientId) throws SQLException {
        return executeClientDelete(connection, "DELETE FROM profile_release r USING check_schema s "
                + "WHERE r.check_schema_id=s.id AND s.client_id=?", clientId);
    }

    static int deleteClientCheckElements(Connection connection, long clientId) throws SQLException {
        return deleteClientSchemaCopy(connection, "release_check_element", clientId);
    }

    static int deleteClientUnits(Connection connection, long clientId) throws SQLException {
        return deleteClientSchemaCopy(connection, "release_unit_under_test", clientId);
    }

    static int deleteClientAssignments(Connection connection, long clientId) throws SQLException {
        return deleteClientSchemaCopy(connection, "release_categorized_check_element_type", clientId);
    }

    static int deleteClientCategories(Connection connection, long clientId) throws SQLException {
        return deleteClientSchemaCopy(connection, "release_category", clientId);
    }

    static int deleteClientCheckElementTypes(Connection connection, long clientId) throws SQLException {
        return deleteClientSchemaCopy(connection, "release_check_element_type", clientId);
    }

    static int deleteClientSchemaReleases(Connection connection, long clientId) throws SQLException {
        return deleteUnusedSchemaReleases(connection, clientId);
    }

    private static int executeClientDelete(Connection connection, String sql, long clientId) throws SQLException {
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            return statement.executeUpdate();
        }
    }

    private static int deleteClientSchemaCopy(Connection connection, String table, long clientId) throws SQLException {
        String sql = "DELETE FROM " + table + " c USING schema_release r, check_schema s "
                + "WHERE c.schema_release_id=r.id AND r.check_schema_id=s.id AND s.client_id=?";
        return executeClientDelete(connection, sql, clientId);
    }

    static ProfileMetadata readProfileMetadata(Connection connection, long clientId, long profileId) throws SQLException {
        String sql = "SELECT p.check_schema_id,p.name FROM check_profile p JOIN check_schema s ON s.id=p.check_schema_id "
                + "WHERE s.client_id=? AND p.id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new NotFoundException("PROFILE_NOT_FOUND");
                return new ProfileMetadata(row.getLong("check_schema_id"), row.getString("name"));
            }
        }
    }

    static SchemaContent readSchemaContent(Connection connection, long clientId, long schemaId) throws SQLException {
        return new SchemaContent(readCategories(connection, clientId, schemaId), readCheckElementTypes(connection, clientId, schemaId),
                readAssignments(connection, clientId, schemaId), readUnits(connection, clientId, schemaId),
                readCheckElements(connection, clientId, schemaId));
    }

    static List<SchemaContent.Category> readCategories(Connection connection, long clientId, long schemaId) throws SQLException {
        List<SchemaContent.Category> rows = new ArrayList<>();
        String sql = "SELECT c.id,c.name FROM category c JOIN check_schema s ON s.id=c.check_schema_id "
                + "WHERE s.client_id=? AND s.id=? AND c.check_schema_id=s.id "
                + "AND EXISTS (SELECT 1 FROM check_profile p WHERE p.check_schema_id=s.id) ORDER BY c.id";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId); statement.setLong(2, schemaId);
            try (var result = statement.executeQuery()) { while (result.next()) rows.add(new SchemaContent.Category(result.getLong(1), result.getString(2))); }
        }
        return List.copyOf(rows);
    }

    static List<SchemaContent.CheckElementType> readCheckElementTypes(Connection connection, long clientId, long schemaId) throws SQLException {
        List<SchemaContent.CheckElementType> rows = new ArrayList<>();
        String sql = "SELECT t.id,t.name,t.unit FROM check_element_type t JOIN check_schema s ON s.id=t.check_schema_id "
                + "WHERE s.client_id=? AND s.id=? AND t.check_schema_id=s.id "
                + "AND EXISTS (SELECT 1 FROM check_profile p WHERE p.check_schema_id=s.id) ORDER BY t.id";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId); statement.setLong(2, schemaId);
            try (var result = statement.executeQuery()) { while (result.next()) rows.add(new SchemaContent.CheckElementType(result.getLong(1), result.getString(2), result.getString(3))); }
        }
        return List.copyOf(rows);
    }

    static List<SchemaContent.CategorizedCheckElementType> readAssignments(Connection connection, long clientId, long schemaId) throws SQLException {
        List<SchemaContent.CategorizedCheckElementType> rows = new ArrayList<>();
        String sql = "SELECT a.id,a.category_id,a.check_element_type_id,a.importance FROM categorized_check_element_type a "
                + "JOIN check_schema s ON s.id=a.check_schema_id WHERE s.client_id=? AND s.id=? AND a.check_schema_id=s.id "
                + "AND EXISTS (SELECT 1 FROM check_profile p WHERE p.check_schema_id=s.id) ORDER BY a.id";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId); statement.setLong(2, schemaId);
            try (var result = statement.executeQuery()) { while (result.next()) rows.add(new SchemaContent.CategorizedCheckElementType(
                    result.getLong(1), result.getLong(2), result.getLong(3), result.getInt(4))); }
        }
        return List.copyOf(rows);
    }

    static List<SchemaContent.UnitUnderTest> readUnits(Connection connection, long clientId, long schemaId) throws SQLException {
        List<SchemaContent.UnitUnderTest> rows = new ArrayList<>();
        String sql = "SELECT u.id,u.category_id,u.name FROM unit_under_test u JOIN check_schema s ON s.id=u.check_schema_id "
                + "WHERE s.client_id=? AND s.id=? AND u.check_schema_id=s.id "
                + "AND EXISTS (SELECT 1 FROM check_profile p WHERE p.check_schema_id=s.id) ORDER BY u.id";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId); statement.setLong(2, schemaId);
            try (var result = statement.executeQuery()) { while (result.next()) rows.add(new SchemaContent.UnitUnderTest(result.getLong(1), result.getLong(2), result.getString(3))); }
        }
        return List.copyOf(rows);
    }

    static List<SchemaContent.CheckElement> readCheckElements(Connection connection, long clientId, long schemaId) throws SQLException {
        List<SchemaContent.CheckElement> rows = new ArrayList<>();
        String sql = "SELECT e.id,e.unit_under_test_id,e.categorized_check_element_type_id,e.max_value FROM check_element e "
                + "JOIN unit_under_test u ON u.id=e.unit_under_test_id JOIN check_schema s ON s.id=u.check_schema_id "
                + "WHERE s.client_id=? AND s.id=? AND u.check_schema_id=s.id "
                + "AND EXISTS (SELECT 1 FROM check_profile p WHERE p.check_schema_id=s.id AND p.check_schema_id=u.check_schema_id) "
                + "ORDER BY e.id";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId); statement.setLong(2, schemaId);
            try (var result = statement.executeQuery()) { while (result.next()) rows.add(new SchemaContent.CheckElement(
                    result.getLong(1), result.getLong(2), result.getLong(3), result.getBigDecimal(4))); }
        }
        return List.copyOf(rows);
    }

    static ProfileContent readProfileContent(Connection connection, long clientId, long profileId) throws SQLException {
        return new ProfileContent(readQualityElementTypes(connection, clientId, profileId), readQualityElements(connection, clientId, profileId));
    }

    static List<ProfileContent.QualityElementType> readQualityElementTypes(Connection connection, long clientId, long profileId) throws SQLException {
        List<ProfileContent.QualityElementType> rows = new ArrayList<>();
        String sql = "SELECT q.id,q.name FROM quality_element_type q JOIN check_schema s ON s.id=q.check_schema_id "
                + "WHERE s.client_id=? AND q.check_profile_id=? AND q.check_schema_id=s.id "
                + "AND EXISTS (SELECT 1 FROM check_profile p WHERE p.id=q.check_profile_id AND p.check_schema_id=q.check_schema_id) "
                + "ORDER BY q.id";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId); statement.setLong(2, profileId);
            try (var result = statement.executeQuery()) { while (result.next()) rows.add(new ProfileContent.QualityElementType(result.getLong(1), result.getString(2))); }
        }
        return List.copyOf(rows);
    }

    static List<ProfileContent.QualityElement> readQualityElements(Connection connection, long clientId, long profileId) throws SQLException {
        List<ProfileContent.QualityElement> rows = new ArrayList<>();
        String sql = "SELECT q.id,q.quality_element_type_id,q.categorized_check_element_type_id FROM quality_element q "
                + "JOIN check_schema s ON s.id=q.check_schema_id WHERE s.client_id=? AND q.check_profile_id=? AND q.check_schema_id=s.id "
                + "AND EXISTS (SELECT 1 FROM check_profile p WHERE p.id=q.check_profile_id AND p.check_schema_id=q.check_schema_id) ORDER BY q.id";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId); statement.setLong(2, profileId);
            try (var result = statement.executeQuery()) { while (result.next()) rows.add(new ProfileContent.QualityElement(
                    result.getLong(1), result.getLong(2), result.getLong(3))); }
        }
        return List.copyOf(rows);
    }

    static long findSchemaRelease(Connection connection, long clientId, long schemaId, String digest) throws SQLException {
        String sql = "SELECT r.id FROM schema_release r JOIN check_schema s ON s.id=r.check_schema_id "
                + "WHERE s.client_id=? AND r.check_schema_id=? AND r.content_digest=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId); statement.setLong(2, schemaId); statement.setString(3, digest);
            try (var row = statement.executeQuery()) { return row.next() ? row.getLong(1) : 0; }
        }
    }

    static long insertSchemaRelease(Connection connection, long clientId, long schemaId, String actor, String digest) throws SQLException {
        String sql = "INSERT INTO schema_release(check_schema_id,content_digest,created_by) "
                + "SELECT s.id,?,? FROM check_schema s WHERE s.client_id=? AND s.id=? RETURNING id";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setString(1, digest); statement.setString(2, actor); statement.setLong(3, clientId); statement.setLong(4, schemaId);
            try (var row = statement.executeQuery()) { return row.next() ? row.getLong(1) : 0; }
        }
    }

    private static long findOrCreateSchemaRelease(Connection connection, long clientId, long schemaId, String actor,
            String digest, SchemaContent content) throws SQLException {
        long existing = findSchemaRelease(connection, clientId, schemaId, digest);
        if (existing != 0) return existing;
        long releaseId = insertSchemaRelease(connection, clientId, schemaId, actor, digest);
        if (releaseId == 0) throw new NotFoundException("CLIENT_NOT_FOUND");
        copyCategories(connection, clientId, releaseId, schemaId, content);
        copyCheckElementTypes(connection, clientId, releaseId, schemaId, content);
        copyAssignments(connection, clientId, releaseId, schemaId, content);
        copyUnits(connection, clientId, releaseId, schemaId, content);
        copyCheckElements(connection, clientId, releaseId, schemaId, content);
        return releaseId;
    }

    static int copyCategories(Connection connection, long clientId, long releaseId, long schemaId, SchemaContent content) throws SQLException {
        String sql = "INSERT INTO release_category(schema_release_id,origin_id,name) SELECT r.id,?,? FROM schema_release r "
                + "JOIN check_schema s ON s.id=r.check_schema_id WHERE s.client_id=? AND s.id=? AND r.id=?";
        int count = 0;
        for (var item : content.categories()) count += executeCopy(connection, sql, statement -> {
            statement.setLong(1, item.id()); statement.setString(2, item.name()); statement.setLong(3, clientId);
            statement.setLong(4, schemaId); statement.setLong(5, releaseId);
        });
        return count;
    }

    static int copyCheckElementTypes(Connection connection, long clientId, long releaseId, long schemaId, SchemaContent content) throws SQLException {
        String sql = "INSERT INTO release_check_element_type(schema_release_id,origin_id,name,unit) SELECT r.id,?,?,? FROM schema_release r "
                + "JOIN check_schema s ON s.id=r.check_schema_id WHERE s.client_id=? AND s.id=? AND r.id=?";
        int count = 0;
        for (var item : content.checkElementTypes()) count += executeCopy(connection, sql, statement -> {
            statement.setLong(1, item.id()); statement.setString(2, item.name()); setNullableString(statement, 3, item.unit());
            statement.setLong(4, clientId); statement.setLong(5, schemaId); statement.setLong(6, releaseId);
        });
        return count;
    }

    static int copyAssignments(Connection connection, long clientId, long releaseId, long schemaId, SchemaContent content) throws SQLException {
        String sql = "INSERT INTO release_categorized_check_element_type(schema_release_id,origin_id,category_id,check_element_type_id,importance) "
                + "SELECT r.id,?,c.id,t.id,? FROM schema_release r JOIN check_schema s ON s.id=r.check_schema_id "
                + "JOIN release_category c ON c.schema_release_id=r.id AND c.origin_id=? "
                + "JOIN release_check_element_type t ON t.schema_release_id=r.id AND t.origin_id=? "
                + "WHERE s.client_id=? AND s.id=? AND r.id=?";
        int count = 0;
        for (var item : content.categorizedCheckElementTypes()) count += executeCopy(connection, sql, statement -> {
            statement.setLong(1, item.id()); statement.setInt(2, item.importance()); statement.setLong(3, item.categoryId());
            statement.setLong(4, item.checkElementTypeId()); statement.setLong(5, clientId); statement.setLong(6, schemaId);
            statement.setLong(7, releaseId);
        });
        return count;
    }

    static int copyUnits(Connection connection, long clientId, long releaseId, long schemaId, SchemaContent content) throws SQLException {
        String sql = "INSERT INTO release_unit_under_test(schema_release_id,origin_id,category_id,name) SELECT r.id,?,c.id,? "
                + "FROM schema_release r JOIN check_schema s ON s.id=r.check_schema_id "
                + "JOIN release_category c ON c.schema_release_id=r.id AND c.origin_id=? "
                + "WHERE s.client_id=? AND s.id=? AND r.id=?";
        int count = 0;
        for (var item : content.unitsUnderTest()) count += executeCopy(connection, sql, statement -> {
            statement.setLong(1, item.id()); statement.setString(2, item.name()); statement.setLong(3, item.categoryId());
            statement.setLong(4, clientId); statement.setLong(5, schemaId); statement.setLong(6, releaseId);
        });
        return count;
    }

    static int copyCheckElements(Connection connection, long clientId, long releaseId, long schemaId, SchemaContent content) throws SQLException {
        String sql = "INSERT INTO release_check_element(schema_release_id,origin_id,unit_under_test_id,categorized_check_element_type_id,max_value) "
                + "SELECT r.id,?,u.id,a.id,? FROM schema_release r JOIN check_schema s ON s.id=r.check_schema_id "
                + "JOIN release_unit_under_test u ON u.schema_release_id=r.id AND u.origin_id=? "
                + "JOIN release_categorized_check_element_type a ON a.schema_release_id=r.id AND a.origin_id=? "
                + "WHERE s.client_id=? AND s.id=? AND r.id=?";
        int count = 0;
        for (var item : content.checkElements()) count += executeCopy(connection, sql, statement -> {
            statement.setLong(1, item.id()); if (item.maxValue() == null) statement.setNull(2, Types.NUMERIC); else statement.setBigDecimal(2, item.maxValue());
            statement.setLong(3, item.unitUnderTestId()); statement.setLong(4, item.categorizedCheckElementTypeId());
            statement.setLong(5, clientId); statement.setLong(6, schemaId); statement.setLong(7, releaseId);
        });
        return count;
    }

    static ProfileReleaseInsertion insertProfileRelease(Connection connection, long clientId, long profileId, ProfileMetadata metadata,
            long schemaReleaseId, String actor, String digest) throws SQLException {
        String sql = "INSERT INTO profile_release(check_schema_id,schema_release_id,origin_profile_id,release_number,name,content_digest,released_by) "
                + "SELECT p.check_schema_id,?,p.id,COALESCE((SELECT max(previous.release_number)+1 FROM profile_release previous "
                + "WHERE previous.check_schema_id=p.check_schema_id AND previous.origin_profile_id=p.id),1),p.name,?,? "
                + "FROM check_profile p JOIN check_schema s ON s.id=p.check_schema_id "
                + "JOIN schema_release sr ON sr.id=? AND sr.check_schema_id=p.check_schema_id "
                + "WHERE s.client_id=? AND p.id=? AND p.check_schema_id=? AND sr.check_schema_id=p.check_schema_id "
                + "RETURNING id,release_number,released_at,released_by";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, schemaReleaseId); statement.setString(2, digest); statement.setString(3, actor);
            statement.setLong(4, schemaReleaseId); statement.setLong(5, clientId); statement.setLong(6, profileId);
            statement.setLong(7, metadata.schemaId());
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new IllegalStateException("Profile release insert returned no row");
                return new ProfileReleaseInsertion(row.getLong("id"), mapRelease(row));
            }
        }
    }

    static int copyQualityElementTypes(Connection connection, long clientId, long releaseId, ProfileContent content) throws SQLException {
        String sql = "INSERT INTO release_quality_element_type(profile_release_id,origin_id,name) SELECT r.id,?,? "
                + "FROM profile_release r JOIN check_schema s ON s.id=r.check_schema_id "
                + "JOIN check_profile p ON p.id=r.origin_profile_id AND p.check_schema_id=r.check_schema_id "
                + "WHERE s.client_id=? AND r.id=?";
        int count = 0;
        for (var item : content.qualityElementTypes()) count += executeCopy(connection, sql, statement -> {
            statement.setLong(1, item.id()); statement.setString(2, item.name()); statement.setLong(3, clientId); statement.setLong(4, releaseId);
        });
        return count;
    }

    static int copyQualityElements(Connection connection, long clientId, long releaseId, long schemaReleaseId,
            ProfileContent content) throws SQLException {
        String sql = "INSERT INTO release_quality_element(profile_release_id,schema_release_id,origin_id,quality_element_type_id,categorized_check_element_type_id) "
                + "SELECT p.id,p.schema_release_id,?,t.id,a.id FROM profile_release p JOIN check_schema s ON s.id=p.check_schema_id "
                + "JOIN release_quality_element_type t ON t.profile_release_id=p.id AND t.origin_id=? "
                + "JOIN release_categorized_check_element_type a ON a.schema_release_id=p.schema_release_id AND a.origin_id=? "
                + "JOIN check_profile d ON d.id=p.origin_profile_id AND d.check_schema_id=p.check_schema_id "
                + "WHERE s.client_id=? AND p.id=? AND p.schema_release_id=? AND p.check_schema_id=s.id";
        int count = 0;
        for (var item : content.qualityElements()) count += executeCopy(connection, sql, statement -> {
            statement.setLong(1, item.id()); statement.setLong(2, item.qualityElementTypeId()); statement.setLong(3, item.categorizedCheckElementTypeId());
            statement.setLong(4, clientId); statement.setLong(5, releaseId); statement.setLong(6, schemaReleaseId);
        });
        return count;
    }

    private static int executeCopy(Connection connection, String sql, StatementBinder binder) throws SQLException {
        try (var statement = connection.prepareStatement(sql)) { binder.bind(statement); return statement.executeUpdate(); }
    }

    private static void setNullableString(java.sql.PreparedStatement statement, int index, String value) throws SQLException {
        if (value == null) statement.setNull(index, Types.VARCHAR); else statement.setString(index, value);
    }

    private static ProfileRelease mapRelease(java.sql.ResultSet row) throws SQLException {
        return new ProfileRelease(row.getInt("release_number"), row.getObject("released_at", OffsetDateTime.class).toInstant(),
                row.getString("released_by"));
    }

    private static RuntimeException persistenceFailure(SQLException failure) {
        if ("23505".equals(failure.getSQLState()) || "40001".equals(failure.getSQLState())) return new ReleaseConflictException();
        return new IllegalStateException("Profile release persistence failed", failure);
    }

    record ProfileMetadata(long schemaId, String name) { }

    private record ReleaseState(ProfileRelease release, String name, String profileDigest, String schemaDigest) { }

    record ProfileReleaseInsertion(long id, ProfileRelease release) { }

    @FunctionalInterface
    private interface StatementBinder { void bind(java.sql.PreparedStatement statement) throws SQLException; }
}
