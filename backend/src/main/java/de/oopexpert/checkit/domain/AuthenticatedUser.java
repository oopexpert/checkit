package de.oopexpert.checkit.domain;

public record AuthenticatedUser(String username, boolean passwordChangeRequired, boolean canManageUsers,
        boolean canManageClients) { }
