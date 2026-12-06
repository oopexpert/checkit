package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.domain.AccessDeniedException;
import de.oopexpert.checkit.domain.AlreadyExistsException;
import de.oopexpert.checkit.domain.AuthenticationFailedException;
import de.oopexpert.checkit.domain.NotAuthenticatedException;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.PasswordChangeRequiredException;
import de.oopexpert.checkit.domain.ValidationException;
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
        if (error instanceof de.oopexpert.security.domain.model.exception.LoginException) return new AuthenticationFailedException();
        if (error instanceof de.oopexpert.security.domain.model.exception.NotAuthenticatedException) return new NotAuthenticatedException("NOT_AUTHENTICATED");
        if (error instanceof de.oopexpert.security.domain.model.exception.PasswordChangeRequiredException) return new PasswordChangeRequiredException();
        if (error instanceof de.oopexpert.security.domain.model.exception.AccessDeniedException) return new AccessDeniedException();
        if (error instanceof de.oopexpert.security.domain.model.exception.NotFoundException) return new NotFoundException("USER_NOT_FOUND");
        if (error instanceof de.oopexpert.security.domain.model.exception.UserAlreadyExistsException) return new AlreadyExistsException("USER_ALREADY_EXISTS");
        if (error instanceof de.oopexpert.security.domain.model.exception.SystemObjectProtectedException) return new de.oopexpert.checkit.domain.SystemUserProtectedException();
        if (error instanceof de.oopexpert.security.domain.model.exception.LastAdminDeleteException) return new de.oopexpert.checkit.domain.LastAdministratorException();
        if (error instanceof de.oopexpert.security.domain.model.exception.ValidationException validation) return validation(validation.getFieldErrors());
        return new IllegalStateException("INTERNAL_ERROR", error);
    }

    private ValidationException validation(Map<String, String> errors) {
        List<de.oopexpert.checkit.domain.FieldError> fields = errors.entrySet().stream()
                .map(entry -> new de.oopexpert.checkit.domain.FieldError(field(entry.getKey()), code(entry.getKey())))
                .toList();
        return new ValidationException(fields);
    }

    private String field(String key) {
        return switch (key) {
            case "benutzername" -> "username";
            case "passwort" -> "newPassword";
            case "altesPasswort" -> "currentPassword";
            default -> "initialPassword";
        };
    }

    private String code(String key) {
        return key.equals("altesPasswort") ? "CURRENT_PASSWORD_WRONG" : "INVALID";
    }
}
