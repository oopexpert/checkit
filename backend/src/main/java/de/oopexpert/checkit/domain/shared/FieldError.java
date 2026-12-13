package de.oopexpert.checkit.domain.shared;

import java.util.Map;

public record FieldError(String field, String code, Map<String, Object> params) {

    public FieldError {
        params = params == null || params.isEmpty() ? Map.of() : Map.copyOf(params);
    }

    public FieldError(String field, String code) {
        this(field, code, Map.of());
    }
}
