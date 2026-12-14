package de.oopexpert.checkit.adapters.outbound.persistence;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class JdbcCheckEntryRepositoryTest {
    @Test
    void comparesRatingsNumericallyAndHandlesNulls() {
        assertTrue(JdbcCheckEntryRepository.sameRating(null, null));
        assertFalse(JdbcCheckEntryRepository.sameRating(null, BigDecimal.ONE));
        assertFalse(JdbcCheckEntryRepository.sameRating(BigDecimal.ONE, null));
        assertTrue(JdbcCheckEntryRepository.sameRating(new BigDecimal("1"), new BigDecimal("1.0")));
        assertFalse(JdbcCheckEntryRepository.sameRating(new BigDecimal("1"), new BigDecimal("2")));
    }
}
