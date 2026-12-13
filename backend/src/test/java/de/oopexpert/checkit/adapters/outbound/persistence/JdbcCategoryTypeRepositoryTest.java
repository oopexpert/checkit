package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertInstanceOf;

import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import java.sql.SQLException;
import org.junit.jupiter.api.Test;

class JdbcCategoryTypeRepositoryTest {
    @Test
    void mapsForeignKeyRestrictionStatesToMarker() {
        assertInstanceOf(ReferenceRestrictedException.class, JdbcCategoryTypeRepository.removalFailure(new SQLException("restricted", "23001")));
        assertInstanceOf(ReferenceRestrictedException.class, JdbcCategoryTypeRepository.removalFailure(new SQLException("foreign key", "23503")));
    }

    @Test
    void mapsUnexpectedSqlStatesToPersistenceFailure() {
        assertInstanceOf(IllegalStateException.class, JdbcCategoryTypeRepository.removalFailure(new SQLException("unexpected", "08006")));
    }
}
