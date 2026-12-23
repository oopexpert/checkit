package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;

import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import de.oopexpert.checkit.domain.schema.CategoryTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.shared.FieldError;
import de.oopexpert.checkit.domain.shared.ValidationException;
import java.sql.SQLException;
import java.util.Map;
import org.junit.jupiter.api.Test;

class JdbcCategoryTypeRepositoryTest {
    private static final SQLException CHECK_FAILURE = new SQLException("rejected", "23514");

    @Test
    void mapsForeignKeyRestrictionStatesToMarker() {
        assertInstanceOf(ReferenceRestrictedException.class, JdbcCategoryTypeRepository.removalFailure(new SQLException("restricted", "23001")));
        assertInstanceOf(ReferenceRestrictedException.class, JdbcCategoryTypeRepository.removalFailure(new SQLException("foreign key", "23503")));
    }

    @Test
    void mapsUnexpectedSqlStatesToPersistenceFailure() {
        assertInstanceOf(IllegalStateException.class, JdbcCategoryTypeRepository.removalFailure(new SQLException("unexpected", "08006")));
    }

    /** AC15: a value rejected by the database is reported for the field whose constraint rejected it. */
    @Test
    void levelConstraintViolationIsMappedToLevelNotImportance() {
        ValidationException level = assertInstanceOf(ValidationException.class,
                JdbcCategoryTypeRepository.mapConstraintFailure("23514", "ck_cct_level", CHECK_FAILURE));
        assertEquals(new FieldError("level", "LEVEL_OUT_OF_RANGE", Map.of("min", 1, "max", 10)), level.fieldErrors().getFirst());

        ValidationException importance = assertInstanceOf(ValidationException.class,
                JdbcCategoryTypeRepository.mapConstraintFailure("23514", "ck_cct_importance", CHECK_FAILURE));
        assertEquals(new FieldError("importance", "IMPORTANCE_OUT_OF_RANGE", Map.of("min", 1, "max", 10)),
                importance.fieldErrors().getFirst());
    }

    @Test
    void unknownCheckConstraintIsAPersistenceFailureAndUniqueStaysConflict() {
        assertInstanceOf(IllegalStateException.class, JdbcCategoryTypeRepository.mapConstraintFailure("23514", "ck_other", CHECK_FAILURE));
        assertInstanceOf(IllegalStateException.class, JdbcCategoryTypeRepository.mapConstraintFailure("23514", null, CHECK_FAILURE));
        assertInstanceOf(CategoryTypeAlreadyExistsException.class,
                JdbcCategoryTypeRepository.mapConstraintFailure("23505", "uq_cct_category_type", CHECK_FAILURE));
    }
}
