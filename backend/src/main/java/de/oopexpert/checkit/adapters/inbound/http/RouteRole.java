package de.oopexpert.checkit.adapters.inbound.http;

public enum RouteRole implements io.javalin.security.RouteRole {
    PUBLIC, SESSION_OPTIONAL, SESSION_REQUIRED
}
