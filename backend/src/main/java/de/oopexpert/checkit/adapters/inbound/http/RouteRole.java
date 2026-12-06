package de.oopexpert.checkit.adapters.inbound.http;

public enum RouteRole implements io.javalin.security.RouteRole {
    PUBLIC, SESSION_OPTIONAL, LOGIN_NO_BIND, SESSION_REQUIRED
}
