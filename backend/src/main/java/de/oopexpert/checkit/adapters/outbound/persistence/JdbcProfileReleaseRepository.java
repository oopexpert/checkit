package de.oopexpert.checkit.adapters.outbound.persistence;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.DataSourcePort;
import de.oopexpert.checkit.ProfileReleaseRepositoryPort;
import de.oopexpert.checkit.domain.release.ContentDigest;
import de.oopexpert.checkit.domain.release.ChangeToken;
import de.oopexpert.checkit.domain.release.DraftChangedException;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.release.NothingToReleaseException;
import de.oopexpert.checkit.domain.release.ProfileContent;
import de.oopexpert.checkit.domain.release.ProfileRelease;
import de.oopexpert.checkit.domain.release.ProfileReleaseStatus;
import de.oopexpert.checkit.domain.release.ReleaseConflictException;
import de.oopexpert.checkit.domain.release.SchemaContent;
import de.oopexpert.checkit.domain.shared.ValidationException;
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
                if (!row.next()) throw new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND);
                return row.getObject("release_number") == null ? Optional.empty() : Optional.of(mapRelease(row));
            }
        } catch (SQLException failure) {
            throw persistenceFailure(failure);
        }
    }

    @Override
    public boolean hasRequiredRatings(long clientId, long profileId) {
        String sql = "SELECT EXISTS (SELECT 1 FROM profile_release p "
                + "JOIN release_unit_under_test u ON u.schema_release_id=p.schema_release_id "
                + "JOIN release_categorized_check_element_type a ON a.schema_release_id=p.schema_release_id "
                + "AND a.category_id=u.category_id "
                + "JOIN release_quality_element q ON q.profile_release_id=p.id "
                + "AND q.categorized_check_element_type_id=a.id "
                + "JOIN check_schema s ON s.id=p.check_schema_id "
                + "WHERE s.client_id=? AND p.origin_profile_id=? "
                + "AND p.release_number=(SELECT MAX(current.release_number) FROM profile_release current "
                + "WHERE current.check_schema_id=p.check_schema_id AND current.origin_profile_id=p.origin_profile_id))";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var rows = statement.executeQuery()) { return rows.next() && rows.getBoolean(1); }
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

    @Override
    public Map<Long, ProfileRelease> findCurrentReleases(long clientId) {
        String sql = "SELECT DISTINCT ON (r.origin_profile_id) r.origin_profile_id,r.release_number,r.released_at,r.released_by "
                + "FROM profile_release r JOIN check_schema s ON s.id=r.check_schema_id JOIN check_profile p ON p.id=r.origin_profile_id "
                + "AND p.check_schema_id=s.id AND r.check_schema_id=p.check_schema_id "
                + "WHERE s.client_id=? "
                + "ORDER BY r.origin_profile_id,r.release_number DESC";
        try (var connection = dataSource.dataSource().getConnection(); var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            try (var rows = statement.executeQuery()) {
                Map<Long, ProfileRelease> result = new HashMap<>();
                while (rows.next()) result.put(rows.getLong("origin_profile_id"), mapRelease(rows));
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
            throw new ValidationException(List.of(new FieldError("changeToken", ErrorCodes.CHANGE_TOKEN_REQUIRED)));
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
        String sql = "SELECT r.release_number,r.released_at,r.released_by,r.name,r.content_digest,sr.id AS schema_release_id "
                + "FROM profile_release r JOIN check_schema s ON s.id=r.check_schema_id "
                + "JOIN schema_release sr ON sr.id=r.schema_release_id AND sr.check_schema_id=r.check_schema_id "
                + "WHERE s.client_id=? AND r.origin_profile_id=? ORDER BY r.release_number DESC LIMIT 1";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) return Optional.empty();
                // The stored schema digest is only the reuse key of the schema release; the comparison state is
                // recomputed from the frozen copy in the current format.
                String schemaDigest = ContentDigest.of(readFrozenSchemaContent(connection, clientId, row.getLong("schema_release_id")));
                return Optional.of(new ReleaseState(mapRelease(row), row.getString("name"), row.getString("content_digest"),
                        schemaDigest));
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

    static int deleteUnusedSchemaReleases(Connection connection, long clientId) throws SQLException {
        String sql = "DELETE FROM schema_release r USING check_schema s WHERE r.check_schema_id=s.id AND s.client_id=? "
                + "AND NOT EXISTS (SELECT 1 FROM profile_release p WHERE p.schema_release_id=r.id)";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            return statement.executeUpdate();
        }
    }

    static ProfileMetadata readProfileMetadata(Connection connection, long clientId, long profileId) throws SQLException {
        String sql = "SELECT p.check_schema_id,p.name FROM check_profile p JOIN check_schema s ON s.id=p.check_schema_id "
                + "WHERE s.client_id=? AND p.id=?";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId);
            statement.setLong(2, profileId);
            try (var row = statement.executeQuery()) {
                if (!row.next()) throw new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND);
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
        String sql = "SELECT a.id,a.category_id,a.check_element_type_id,a.importance,a.level FROM categorized_check_element_type a "
                + "JOIN check_schema s ON s.id=a.check_schema_id WHERE s.client_id=? AND s.id=? AND a.check_schema_id=s.id "
                + "AND EXISTS (SELECT 1 FROM check_profile p WHERE p.check_schema_id=s.id) ORDER BY a.id";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setLong(1, clientId); statement.setLong(2, schemaId);
            try (var result = statement.executeQuery()) { while (result.next()) rows.add(new SchemaContent.CategorizedCheckElementType(
                    result.getLong(1), result.getLong(2), result.getLong(3), result.getInt(4), result.getInt(5))); }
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
        String sql = "SELECT e.id,e.unit_under_test_id,e.categorized_check_element_type_id,e.default_quantity FROM check_element e "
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

    /**
     * Reads the frozen copy of a schema release back as {@link SchemaContent} (ids are the origin ids of the draft rows;
     * references are translated from copy ids to origin ids). Every statement is filtered by client through the schema.
     */
    static SchemaContent readFrozenSchemaContent(Connection connection, long clientId, long schemaReleaseId) throws SQLException {
        List<SchemaContent.Category> categories = new ArrayList<>();
        String categorySql = "SELECT c.origin_id,c.name FROM release_category c JOIN schema_release sr ON sr.id=c.schema_release_id "
                + "JOIN check_schema s ON s.id=sr.check_schema_id WHERE s.client_id=? AND sr.id=? ORDER BY c.origin_id";
        try (var statement = connection.prepareStatement(categorySql)) {
            statement.setLong(1, clientId); statement.setLong(2, schemaReleaseId);
            try (var result = statement.executeQuery()) {
                while (result.next()) categories.add(new SchemaContent.Category(result.getLong(1), result.getString(2)));
            }
        }
        List<SchemaContent.CheckElementType> types = new ArrayList<>();
        String typeSql = "SELECT t.origin_id,t.name,t.unit FROM release_check_element_type t "
                + "JOIN schema_release sr ON sr.id=t.schema_release_id JOIN check_schema s ON s.id=sr.check_schema_id "
                + "WHERE s.client_id=? AND sr.id=? ORDER BY t.origin_id";
        try (var statement = connection.prepareStatement(typeSql)) {
            statement.setLong(1, clientId); statement.setLong(2, schemaReleaseId);
            try (var result = statement.executeQuery()) {
                while (result.next()) types.add(new SchemaContent.CheckElementType(result.getLong(1), result.getString(2), result.getString(3)));
            }
        }
        List<SchemaContent.CategorizedCheckElementType> assignments = new ArrayList<>();
        String assignmentSql = "SELECT a.origin_id,c.origin_id,t.origin_id,a.importance,a.level "
                + "FROM release_categorized_check_element_type a JOIN schema_release sr ON sr.id=a.schema_release_id "
                + "JOIN check_schema s ON s.id=sr.check_schema_id "
                + "JOIN release_category c ON c.id=a.category_id AND c.schema_release_id=a.schema_release_id "
                + "JOIN release_check_element_type t ON t.id=a.check_element_type_id AND t.schema_release_id=a.schema_release_id "
                + "WHERE s.client_id=? AND sr.id=? ORDER BY a.origin_id";
        try (var statement = connection.prepareStatement(assignmentSql)) {
            statement.setLong(1, clientId); statement.setLong(2, schemaReleaseId);
            try (var result = statement.executeQuery()) {
                while (result.next()) assignments.add(new SchemaContent.CategorizedCheckElementType(result.getLong(1),
                        result.getLong(2), result.getLong(3), result.getInt(4), result.getInt(5)));
            }
        }
        List<SchemaContent.UnitUnderTest> units = new ArrayList<>();
        String unitSql = "SELECT u.origin_id,c.origin_id,u.name FROM release_unit_under_test u "
                + "JOIN schema_release sr ON sr.id=u.schema_release_id JOIN check_schema s ON s.id=sr.check_schema_id "
                + "JOIN release_category c ON c.id=u.category_id AND c.schema_release_id=u.schema_release_id "
                + "WHERE s.client_id=? AND sr.id=? ORDER BY u.origin_id";
        try (var statement = connection.prepareStatement(unitSql)) {
            statement.setLong(1, clientId); statement.setLong(2, schemaReleaseId);
            try (var result = statement.executeQuery()) {
                while (result.next()) units.add(new SchemaContent.UnitUnderTest(result.getLong(1), result.getLong(2), result.getString(3)));
            }
        }
        List<SchemaContent.CheckElement> elements = new ArrayList<>();
        String elementSql = "SELECT e.origin_id,u.origin_id,a.origin_id,e.default_quantity FROM release_check_element e "
                + "JOIN schema_release sr ON sr.id=e.schema_release_id JOIN check_schema s ON s.id=sr.check_schema_id "
                + "JOIN release_unit_under_test u ON u.id=e.unit_under_test_id AND u.schema_release_id=e.schema_release_id "
                + "JOIN release_categorized_check_element_type a ON a.id=e.categorized_check_element_type_id "
                + "AND a.schema_release_id=e.schema_release_id "
                + "WHERE s.client_id=? AND sr.id=? ORDER BY e.origin_id";
        try (var statement = connection.prepareStatement(elementSql)) {
            statement.setLong(1, clientId); statement.setLong(2, schemaReleaseId);
            try (var result = statement.executeQuery()) {
                while (result.next()) elements.add(new SchemaContent.CheckElement(result.getLong(1), result.getLong(2),
                        result.getLong(3), result.getBigDecimal(4)));
            }
        }
        return new SchemaContent(categories, types, assignments, units, elements);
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
        if (releaseId == 0) throw new NotFoundException(ErrorCodes.CLIENT_NOT_FOUND);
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
        String sql = "INSERT INTO release_categorized_check_element_type(schema_release_id,origin_id,category_id,check_element_type_id,importance,level) "
                + "SELECT r.id,?,c.id,t.id,?,? FROM schema_release r JOIN check_schema s ON s.id=r.check_schema_id "
                + "JOIN release_category c ON c.schema_release_id=r.id AND c.origin_id=? "
                + "JOIN release_check_element_type t ON t.schema_release_id=r.id AND t.origin_id=? "
                + "WHERE s.client_id=? AND s.id=? AND r.id=?";
        int count = 0;
        for (var item : content.categorizedCheckElementTypes()) count += executeCopy(connection, sql, statement -> {
            statement.setLong(1, item.id()); statement.setInt(2, item.importance()); statement.setInt(3, item.level());
            statement.setLong(4, item.categoryId()); statement.setLong(5, item.checkElementTypeId()); statement.setLong(6, clientId);
            statement.setLong(7, schemaId); statement.setLong(8, releaseId);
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
        String sql = "INSERT INTO release_check_element(schema_release_id,origin_id,unit_under_test_id,categorized_check_element_type_id,default_quantity) "
                + "SELECT r.id,?,u.id,a.id,? FROM schema_release r JOIN check_schema s ON s.id=r.check_schema_id "
                + "JOIN release_unit_under_test u ON u.schema_release_id=r.id AND u.origin_id=? "
                + "JOIN release_categorized_check_element_type a ON a.schema_release_id=r.id AND a.origin_id=? "
                + "WHERE s.client_id=? AND s.id=? AND r.id=?";
        int count = 0;
        for (var item : content.checkElements()) count += executeCopy(connection, sql, statement -> {
            statement.setLong(1, item.id()); if (item.defaultQuantity() == null) statement.setNull(2, Types.NUMERIC); else statement.setBigDecimal(2, item.defaultQuantity());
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
