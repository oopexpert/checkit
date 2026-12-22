package de.oopexpert.checkit.adapters.inbound.http.problem;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Einheitliche Fehlerantwort (angelehnt an RFC 9457): nur stabile Codes, keine anzeigbaren Texte, keine Details.
 * Die Beschriftung bildet das Frontend ueber {@code errors.<code>} ab.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ProblemResponse(String type, int status, String code, String requestId) {

    public static final String CONTENT_TYPE = "application/problem+json; charset=utf-8";

    public static ProblemResponse of(int status, String code, String requestId) {
        return new ProblemResponse("about:blank", status, code, requestId);
    }
}
