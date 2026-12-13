package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;

import de.oopexpert.checkit.domain.identity.AuthenticationFailedException;
import de.oopexpert.checkit.domain.identity.NotAuthenticatedException;
import org.junit.jupiter.api.Test;

class SecurityExceptionTranslatorTest {
    private final SecurityExceptionTranslator translator = new SecurityExceptionTranslator();
    @Test void mapsAuthenticationAndSessionFailuresToDomainCodes() {
        assertInstanceOf(AuthenticationFailedException.class, translator.translate(new de.oopexpert.security.domain.model.exception.LoginException()));
        assertEquals("NOT_AUTHENTICATED", ((NotAuthenticatedException) translator.translate(
                new de.oopexpert.security.domain.model.exception.NotAuthenticatedException())).code());
    }

    @Test void mapsLibraryUserConflictsToAStableConflictCode() {
        var translated = translator.translate(new de.oopexpert.security.domain.model.exception.UserAlreadyExistsException("secret username"));
        assertEquals("USER_ALREADY_EXISTS", ((de.oopexpert.checkit.domain.shared.AlreadyExistsException) translated).code());
    }

    @Test void mapsPrivilegeEscalationToForbidden() {
        var translated = translator.translate(
                new de.oopexpert.security.domain.model.exception.PrivilegeEscalationException("RIGHT_USER_CREATE"));

        assertInstanceOf(de.oopexpert.checkit.domain.identity.AccessDeniedException.class, translated);
    }
    @Test void mapsProtectedUserAndLastAdministratorFailuresToStableCodes() {
        assertEquals("SYSTEM_USER_PROTECTED", translator.translate(
                new de.oopexpert.security.domain.model.exception.SystemObjectProtectedException("internal" )).getMessage());
        assertEquals("LAST_ADMINISTRATOR", translator.translate(
                new de.oopexpert.security.domain.model.exception.LastAdminDeleteException()).getMessage());
        assertEquals("USER_NOT_FOUND", translator.translate(
                new de.oopexpert.security.domain.model.exception.NotFoundException("resource", "identifier")).getMessage());
    }
    @Test void mapsGermanLibraryFieldKeysWithoutExposingMessages() {
        var library = new de.oopexpert.security.domain.model.exception.ValidationException(java.util.Map.of("benutzername", "Text", "altesPasswort", "Text"));
        var translated = (de.oopexpert.checkit.domain.shared.ValidationException) translator.translate(library,
                SecurityExceptionTranslator.Operation.PASSWORD_CHANGE);
        assertEquals(java.util.Set.of("username", "currentPassword"), translated.fieldErrors().stream().map(e -> e.field()).collect(java.util.stream.Collectors.toSet()));
        assertEquals("CURRENT_PASSWORD_WRONG", translated.fieldErrors().stream()
                .filter(error -> error.field().equals("currentPassword")).findFirst().orElseThrow().code());
    }

    @Test void mapsIncorrectCurrentPasswordToStableFieldError() {
        var library = new de.oopexpert.security.domain.model.exception.ValidationException(
                java.util.Map.of("altesPasswort", "sensitive library detail"));

        var translated = (de.oopexpert.checkit.domain.shared.ValidationException) translator.translate(library,
                SecurityExceptionTranslator.Operation.PASSWORD_CHANGE);

        assertEquals("currentPassword", translated.fieldErrors().getFirst().field());
        assertEquals("CURRENT_PASSWORD_WRONG", translated.fieldErrors().getFirst().code());
        org.junit.jupiter.api.Assertions.assertFalse(translated.getMessage().contains("sensitive library detail"));
    }

    @Test void mapsPasswordKeyToTheFieldOfEachOperation() {
        var library = new de.oopexpert.security.domain.model.exception.ValidationException(
                java.util.Map.of("passwort", "Text"));

        assertEquals("initialPassword", translatedField(library, SecurityExceptionTranslator.Operation.USER_CREATE));
        assertEquals("newInitialPassword", translatedField(library, SecurityExceptionTranslator.Operation.PASSWORD_RESET));
        assertEquals("newPassword", translatedField(library, SecurityExceptionTranslator.Operation.PASSWORD_CHANGE));
    }

    @Test void doesNotForwardUnknownLibraryKeysAsFieldNames() {
        var library = new de.oopexpert.security.domain.model.exception.ValidationException(
                java.util.Map.of("unknownLibraryField", "sensitive detail"));

        var translated = (de.oopexpert.checkit.domain.shared.ValidationException) translator.translate(library,
                SecurityExceptionTranslator.Operation.PASSWORD_RESET);

        assertEquals(java.util.List.of(), translated.fieldErrors());
        org.junit.jupiter.api.Assertions.assertFalse(translated.getMessage().contains("sensitive detail"));
    }

    private String translatedField(de.oopexpert.security.domain.model.exception.ValidationException library,
            SecurityExceptionTranslator.Operation operation) {
        var translated = (de.oopexpert.checkit.domain.shared.ValidationException) translator.translate(library, operation);
        return translated.fieldErrors().getFirst().field();
    }

    @Test void mapsDatabaseFailuresWithoutReturningTechnicalMessage() {
        var translated = translator.translate(new IllegalStateException("jdbc:postgresql://secret/db"));
        assertEquals("INTERNAL_ERROR", translated.getMessage());
        org.junit.jupiter.api.Assertions.assertFalse(translated.getMessage().contains("secret"));
    }
}
