package de.oopexpert.checkit.domain.shared;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class Validation {

    private final List<FieldError> errors = new ArrayList<>();

    public void add(String field, String code) {
        errors.add(new FieldError(field, code));
    }

    public void add(String field, String code, Map<String, Object> params) {
        errors.add(new FieldError(field, code, params));
    }

    public boolean hasErrors() {
        return !errors.isEmpty();
    }

    public List<FieldError> errors() {
        return List.copyOf(errors);
    }

    public void throwIfInvalid() {
        if (hasErrors()) {
            throw new ValidationException(errors);
        }
    }
}
