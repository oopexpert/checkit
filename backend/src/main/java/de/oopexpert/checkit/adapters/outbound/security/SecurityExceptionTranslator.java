package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.domain.shared.ErrorCodes;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.shared.AlreadyExistsException;
import de.oopexpert.checkit.domain.identity.AuthenticationFailedException;
import de.oopexpert.checkit.domain.identity.NotAuthenticatedException;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.identity.PasswordChangeRequiredException;
import de.oopexpert.checkit.domain.shared.ValidationException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Map;

@Injectable
public class SecurityExceptionTranslator {

    public SecurityExceptionTranslator() {
    }

    public String codeFor(RuntimeException error) {
        return translate(error).getMessage();
    }

    public RuntimeException translate(Throwable error) {
        return translate(error, Operation.NONE);
    }

    public RuntimeException translate(Throwable error, Operation operation) {
        if (error instanceof de.oopexpert.security.domain.model.exception.LoginException) return new AuthenticationFailedException();
        if (error instanceof de.oopexpert.security.domain.model.exception.NotAuthenticatedException) return new NotAuthenticatedException(ErrorCodes.NOT_AUTHENTICATED);
        if (error instanceof de.oopexpert.security.domain.model.exception.PasswordChangeRequiredException) return new PasswordChangeRequiredException();
        if (error instanceof de.oopexpert.security.domain.model.exception.AccessDeniedException) return new AccessDeniedException();
        if (error instanceof de.oopexpert.security.domain.model.exception.PrivilegeEscalationException) return new AccessDeniedException();
        if (error instanceof de.oopexpert.security.domain.model.exception.NotFoundException) {
            return new NotFoundException(operation == Operation.CLIENT_OBJECT ? ErrorCodes.CLIENT_NOT_FOUND : ErrorCodes.USER_NOT_FOUND);
        }
        if (error instanceof de.oopexpert.security.domain.model.exception.UserAlreadyExistsException) return new AlreadyExistsException(ErrorCodes.USER_ALREADY_EXISTS);
        if (error instanceof de.oopexpert.security.domain.model.exception.SystemObjectProtectedException) return new de.oopexpert.checkit.domain.identity.SystemUserProtectedException();
        if (error instanceof de.oopexpert.security.domain.model.exception.LastAdminDeleteException) return new de.oopexpert.checkit.domain.identity.LastAdministratorException();
        if (error instanceof de.oopexpert.security.domain.model.exception.ValidationException validation) {
            return validation(validation.getFieldErrors(), operation);
        }
        return new IllegalStateException(ErrorCodes.INTERNAL_ERROR, error);
    }

    private ValidationException validation(Map<String, String> errors, Operation operation) {
        List<de.oopexpert.checkit.domain.shared.FieldError> fields = errors.entrySet().stream()
                .map(entry -> mapField(entry.getKey(), operation))
                .filter(java.util.Objects::nonNull)
                .toList();
        return new ValidationException(fields);
    }

    private de.oopexpert.checkit.domain.shared.FieldError mapField(String key, Operation operation) {
        String field = field(key, operation);
        return field == null ? null : new de.oopexpert.checkit.domain.shared.FieldError(field, code(key));
    }

    private String field(String key, Operation operation) {
        return switch (key) {
            case "benutzername" -> "username";
            case "passwort" -> switch (operation) {
                case USER_CREATE -> "initialPassword";
                case PASSWORD_RESET -> "newInitialPassword";
                case PASSWORD_CHANGE -> "newPassword";
                case CLIENT_OBJECT, NONE -> null;
            };
            case "altesPasswort" -> operation == Operation.PASSWORD_CHANGE ? "currentPassword" : null;
            default -> null;
        };
    }

    private String code(String key) {
        return key.equals("altesPasswort") ? ErrorCodes.CURRENT_PASSWORD_WRONG : ErrorCodes.INVALID;
    }

    public enum Operation {
        NONE,
        CLIENT_OBJECT,
        USER_CREATE,
        PASSWORD_RESET,
        PASSWORD_CHANGE
    }
}
