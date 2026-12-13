package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertInstanceOf;

import de.oopexpert.checkit.domain.reference.ReferenceRestrictedException;
import java.sql.SQLException;
import org.junit.jupiter.api.Test;

class JdbcCategoryRepositoryTest {
    @Test void mapsRestrictAndForeignKeyRemovalFailuresToReferenceMarker() {
        assertInstanceOf(ReferenceRestrictedException.class,
                JdbcCategoryRepository.removalFailure(new SQLException("restrict", "23001")));
        assertInstanceOf(ReferenceRestrictedException.class,
                JdbcCategoryRepository.removalFailure(new SQLException("foreign key", "23503")));
    }
}
