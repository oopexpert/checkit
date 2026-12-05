package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;

import de.oopexpert.checkit.domain.AuthenticationFailedException;
import de.oopexpert.checkit.domain.NotAuthenticatedException;
import org.junit.jupiter.api.Test;

class SecurityExceptionTranslatorTest {
    private final SecurityExceptionTranslator translator = new SecurityExceptionTranslator();
    @Test void mapsAuthenticationAndSessionFailuresToDomainCodes() {
        assertInstanceOf(AuthenticationFailedException.class, translator.translate(new de.oopexpert.security.domain.model.exception.LoginException()));
        assertEquals("NOT_AUTHENTICATED", ((NotAuthenticatedException) translator.translate(
                new de.oopexpert.security.domain.model.exception.NotAuthenticatedException())).code());
    }
    @Test void mapsGermanLibraryFieldKeysWithoutExposingMessages() {
        var library = new de.oopexpert.security.domain.model.exception.ValidationException(java.util.Map.of("benutzername", "Text", "altesPasswort", "Text"));
        var translated = (de.oopexpert.checkit.domain.ValidationException) translator.translate(library);
        assertEquals(java.util.Set.of("username", "currentPassword"), translated.fieldErrors().stream().map(e -> e.field()).collect(java.util.stream.Collectors.toSet()));
        assertEquals("INVALID", translated.fieldErrors().getFirst().code());
    }

    @Test void mapsDatabaseFailuresWithoutReturningTechnicalMessage() {
        var translated = translator.translate(new IllegalStateException("jdbc:postgresql://secret/db"));
        assertEquals("INTERNAL_ERROR", translated.getMessage());
        org.junit.jupiter.api.Assertions.assertFalse(translated.getMessage().contains("secret"));
    }
}
